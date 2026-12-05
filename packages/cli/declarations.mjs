// @ts-check
/**
 * CMD-73: writes `dist/index.d.ts`, the types of the library (`src/api/index.ts`), as one file
 * that needs nothing else installed.
 *
 * The declarations `tsc` emits would point at Grid's sources and at `zod`, which the package does
 * not carry: the plan's type is inferred from its schema. So this reads the library with the
 * TypeScript compiler (a dev dependency already) and writes each export's signature with every
 * type it reaches printed out in full. A type of Grid's own that has a name (`FloorPlan`,
 * `GridResult`, `RefusalRecord`) is declared once under it and named where it is used; the
 * standard library's (`ReadonlyMap`, `Uint8Array`) are named as they are.
 *
 * Usage: node declarations.mjs [<out file>]   (default: dist/index.d.ts)
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const here = (/** @type {string} */ path) => fileURLToPath(new URL(path, import.meta.url))

/**
 * The library's declarations as text.
 * @param {string} entry the library's source file
 * @param {string} tsconfig the package's tsconfig.json
 * @returns {string}
 */
export function declarationsOf(entry, tsconfig) {
  const config = ts.getParsedCommandLineOfConfigFile(tsconfig, {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n')) } })
  if (config === undefined) throw new Error(`declarations: ${tsconfig} could not be read`)
  const program = ts.createProgram({ rootNames: [entry], options: { ...config.options, noEmit: true } })
  const checker = program.getTypeChecker()
  const source = program.getSourceFile(entry)
  if (source === undefined) throw new Error(`declarations: ${entry} is not in the program`)
  const moduleSymbol = checker.getSymbolAtLocation(source)
  if (moduleSymbol === undefined) throw new Error(`declarations: ${entry} is not a module`)

  /** Grid's own files: in the repository, not under node_modules and not the standard library. */
  const ours = (/** @type {ts.SourceFile} */ file) => !file.fileName.includes(`${sep}node_modules${sep}`) && !file.fileName.includes('/node_modules/') && !program.isSourceFileDefaultLibrary(file)
  const inLib = (/** @type {ts.Symbol | undefined} */ symbol) => (symbol?.declarations ?? []).some((d) => program.isSourceFileDefaultLibrary(d.getSourceFile()))

  /** Each named type of Grid's own, by the type: its name, once taken. */
  /** @type {Map<ts.Type, string>} */
  const names = new Map()
  /** @type {Set<string>} */
  const taken = new Set()
  /** The declarations written, by name, in the order first named. */
  /** @type {Map<string, string>} */
  const declared = new Map()
  /** @type {Map<string, ts.Type>} */
  const toDeclare = new Map()
  /** The JSDoc of a named type, kept with its declaration. */
  /** @type {Map<string, string>} */
  const docs = new Map()

  const fresh = (/** @type {string} */ wanted) => {
    let name = wanted
    for (let n = 2; taken.has(name); n += 1) name = `${wanted}${n}`
    taken.add(name)
    return name
  }

  /** A type worth a name: an object, or a union or intersection with an object or a literal in it. */
  const worthNaming = (/** @type {ts.Type} */ type) => {
    if (type.flags & ts.TypeFlags.Object) return true
    if (type.isUnionOrIntersection()) {
      const members = type.types.filter((t) => !(t.flags & (ts.TypeFlags.BooleanLiteral | ts.TypeFlags.Undefined | ts.TypeFlags.Null)))
      return members.length > 1 && members.some((t) => t.flags & (ts.TypeFlags.Object | ts.TypeFlags.StringLiteral | ts.TypeFlags.NumberLiteral))
    }
    return false
  }

  const docOf = (/** @type {ts.Node} */ node) => {
    const all = ts.getJSDocCommentsAndTags(node).filter(ts.isJSDoc)
    const last = all[all.length - 1]
    return last === undefined ? '' : `${last.getText()}\n`
  }

  // Every type alias and interface of Grid's own with no type parameters is known by its name.
  // The library's own exports first, so they keep their names.
  /** @type {ts.Declaration[]} */
  const namedDeclarations = []
  for (const symbol of checker.getExportsOfModule(moduleSymbol)) {
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
    for (const declaration of target.declarations ?? []) if (ts.isTypeAliasDeclaration(declaration) || ts.isInterfaceDeclaration(declaration)) namedDeclarations.push(declaration)
  }
  for (const file of program.getSourceFiles()) {
    if (!ours(file)) continue
    for (const statement of file.statements) if (ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement)) namedDeclarations.push(statement)
  }
  for (const declaration of namedDeclarations) {
    if (!(ts.isTypeAliasDeclaration(declaration) || ts.isInterfaceDeclaration(declaration))) continue
    if (declaration.typeParameters !== undefined) continue
    const type = checker.getTypeAtLocation(declaration.name)
    if (names.has(type) || !worthNaming(type)) continue
    const name = fresh(declaration.name.text)
    names.set(type, name)
    docs.set(name, docOf(declaration))
  }

  /** Types being printed, so a type that holds itself is named rather than printed forever. */
  /** @type {Set<ts.Type>} */
  const printing = new Set()

  const named = (/** @type {ts.Type} */ type) => {
    const name = names.get(type)
    if (name !== undefined && !declared.has(name) && !toDeclare.has(name)) toDeclare.set(name, type)
    return name
  }

  const key = (/** @type {string} */ text) => (/^[A-Za-z_$][\w$]*$/.test(text) ? text : JSON.stringify(text))

  /**
   * @param {ts.Type} type
   * @param {boolean} top true when this is a named type's own body
   * @returns {string}
   */
  function print(type, top = false) {
    if (!top) {
      const name = named(type)
      if (name !== undefined) return name
    }
    const f = type.flags
    if (f & ts.TypeFlags.Any) return 'any'
    if (f & ts.TypeFlags.Unknown) return 'unknown'
    if (f & ts.TypeFlags.Never) return 'never'
    if (f & ts.TypeFlags.Void) return 'void'
    if (f & ts.TypeFlags.Undefined) return 'undefined'
    if (f & ts.TypeFlags.Null) return 'null'
    if (f & ts.TypeFlags.StringLiteral) return JSON.stringify(/** @type {ts.StringLiteralType} */ (type).value)
    if (f & ts.TypeFlags.NumberLiteral) return String(/** @type {ts.NumberLiteralType} */ (type).value)
    if (f & (ts.TypeFlags.BooleanLiteral | ts.TypeFlags.BigIntLiteral | ts.TypeFlags.EnumLiteral)) return checker.typeToString(type)
    if (f & (ts.TypeFlags.String | ts.TypeFlags.TemplateLiteral | ts.TypeFlags.StringMapping)) return 'string'
    if (f & ts.TypeFlags.Number) return 'number'
    if (f & ts.TypeFlags.Boolean) return 'boolean'
    if (f & ts.TypeFlags.BigInt) return 'bigint'
    if (f & ts.TypeFlags.ESSymbolLike) return 'symbol'
    if (f & ts.TypeFlags.NonPrimitive) return 'object'
    if (f & ts.TypeFlags.TypeParameter) return 'unknown'
    if (type.isUnion()) {
      const members = type.types
      const both = members.some((t) => checker.typeToString(t) === 'true') && members.some((t) => checker.typeToString(t) === 'false')
      const parts = [...new Set(members.filter((t) => !(both && t.flags & ts.TypeFlags.BooleanLiteral)).map((t) => wrap(print(t))))]
      if (both) parts.push('boolean')
      return parts.join(' | ')
    }
    if (type.isIntersection()) return [...new Set(type.types.map((t) => wrap(print(t))))].join(' & ')
    if (f & ts.TypeFlags.Object) return printObject(/** @type {ts.ObjectType} */ (type))
    if (f & (ts.TypeFlags.Index | ts.TypeFlags.IndexedAccess | ts.TypeFlags.Conditional | ts.TypeFlags.Substitution)) return 'unknown'
    throw new Error(`declarations: a type the writer does not know: ${checker.typeToString(type)}`)
  }

  /** A member of a union or intersection, bracketed when it is a function or holds a union itself. */
  const wrap = (/** @type {string} */ text) => (/^\(.*\) => /.test(text) || (/ [|&] /.test(text) && !/^[{[]/.test(text)) ? `(${text})` : text)

  /** @param {ts.Signature} signature */
  function printSignature(signature, arrow = true) {
    const params = signature.getParameters().map((param) => {
      const declaration = /** @type {ts.ParameterDeclaration | undefined} */ (param.valueDeclaration)
      const optional = declaration !== undefined && (declaration.questionToken !== undefined || declaration.initializer !== undefined)
      const rest = declaration?.dotDotDotToken !== undefined
      let type = checker.getTypeOfSymbol(param)
      if (optional && type.isUnion()) type = checker.getNonNullableType(type)
      return `${rest ? '...' : ''}${key(param.name) === param.name ? param.name : 'arg'}${optional ? '?' : ''}: ${print(type)}`
    })
    const returned = print(checker.getReturnTypeOfSignature(signature))
    return arrow ? `(${params.join(', ')}) => ${returned}` : `(${params.join(', ')}): ${returned}`
  }

  /** @param {ts.ObjectType} type */
  function printObject(type) {
    if (checker.isArrayType(type)) {
      const [element] = checker.getTypeArguments(/** @type {ts.TypeReference} */ (type))
      const readonly = type.symbol?.name === 'ReadonlyArray'
      return `${readonly ? 'readonly ' : ''}${wrap(print(/** @type {ts.Type} */ (element)))}[]`
    }
    if (checker.isTupleType(type)) {
      const target = /** @type {ts.TupleType} */ (/** @type {ts.TypeReference} */ (type).target)
      const items = checker.getTypeArguments(/** @type {ts.TypeReference} */ (type)).map((t, i) => {
        const flag = target.elementFlags[i] ?? ts.ElementFlags.Required
        if (flag & ts.ElementFlags.Rest) return `...${wrap(print(t))}[]`
        return `${print(t)}${flag & ts.ElementFlags.Optional ? '?' : ''}`
      })
      return `${target.readonly ? 'readonly ' : ''}[${items.join(', ')}]`
    }
    // The standard library's own types, by name: a consumer has them.
    const symbol = type.aliasSymbol ?? type.symbol
    if (inLib(type.symbol) && type.symbol.name !== '__type' && type.symbol.name !== '__object') {
      const args = /** @type {ts.ObjectFlags} */ (type.objectFlags) & ts.ObjectFlags.Reference ? checker.getTypeArguments(/** @type {ts.TypeReference} */ (type)) : []
      return args.length === 0 ? type.symbol.name : `${type.symbol.name}<${args.map((t) => print(t)).join(', ')}>`
    }
    void symbol
    if (printing.has(type)) {
      // A type that holds itself: named, and declared once its body is printed.
      let name = names.get(type)
      if (name === undefined) {
        name = fresh('Nested')
        names.set(type, name)
      }
      return name
    }
    printing.add(type)
    try {
      const calls = type.getCallSignatures()
      const properties = checker.getPropertiesOfType(type)
      const indexes = checker.getIndexInfosOfType(type)
      if (calls.length === 1 && properties.length === 0 && indexes.length === 0) return printSignature(/** @type {ts.Signature} */ (calls[0]))
      const members = []
      for (const call of calls) members.push(printSignature(call, false))
      for (const index of indexes) members.push(`${index.isReadonly ? 'readonly ' : ''}[key: ${print(index.keyType)}]: ${print(index.type)}`)
      for (const property of properties) {
        const declaration = property.valueDeclaration ?? property.declarations?.[0]
        const optional = (property.flags & ts.SymbolFlags.Optional) !== 0
        const readonly = declaration !== undefined && (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Readonly) !== 0
        let propertyType = checker.getTypeOfSymbol(property)
        if (optional && propertyType.isUnion()) propertyType = checker.getNonNullableType(propertyType)
        const doc = declaration === undefined ? '' : docOf(declaration).replace(/\n$/, '')
        const line = `${readonly ? 'readonly ' : ''}${key(property.name)}${optional ? '?' : ''}: ${print(propertyType)}`
        members.push(doc === '' ? line : `${doc}\n${line}`)
      }
      const text = members.length === 0 ? '{}' : `{\n${members.join(';\n').split('\n').map((l) => `  ${l}`).join('\n')};\n}`
      const name = names.get(type)
      if (name !== undefined && !declared.has(name) && !toDeclare.has(name)) {
        // Named while it was being printed: declare it with this body, and name it here.
        declared.set(name, `export type ${name} = ${text};`)
        return name
      }
      return text
    } finally {
      printing.delete(type)
    }
  }

  // The library's exports: its functions and its named types.
  /** @type {string[]} */
  const exported = []
  for (const symbol of checker.getExportsOfModule(moduleSymbol)) {
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
    if (target.flags & ts.SymbolFlags.Function) {
      const declaration = target.valueDeclaration ?? target.declarations?.[0]
      const doc = declaration === undefined ? '' : docOf(declaration)
      for (const signature of checker.getTypeOfSymbol(target).getCallSignatures()) exported.push(`${doc}export declare function ${symbol.name}${printSignature(signature, false)};`)
    } else if (target.flags & ts.SymbolFlags.Type) {
      const declaration = /** @type {ts.Declaration} */ (target.declarations?.[0])
      const type = checker.getTypeAtLocation(/** @type {ts.TypeAliasDeclaration} */ (declaration).name)
      const name = names.get(type)
      if (name === symbol.name) named(type)
      else exported.push(`${docOf(declaration)}export type ${symbol.name} = ${print(type)};`)
    } else throw new Error(`declarations: the library exports ${symbol.name}, which is neither a function nor a type`)
  }
  // The named types reached, each printed once; printing one may reach more.
  while (toDeclare.size > 0) {
    const [name, type] = /** @type {[string, ts.Type]} */ (toDeclare.entries().next().value)
    toDeclare.delete(name)
    declared.set(name, 'pending')
    declared.set(name, `${docs.get(name) ?? ''}export type ${name} = ${print(type, true)};`)
  }
  const header = [
    '// The types of Grid\'s library, `import ... from \'grid-aec\'`, written by declarations.mjs from',
    '// src/api/index.ts on every build. Self-contained: they need nothing else installed.',
    '',
  ]
  return `${[...header, ...exported, '', ...declared.values()].join('\n')}\n`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] ?? here('./dist/index.d.ts')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, declarationsOf(here('./src/api/index.ts'), here('./tsconfig.json')))
}

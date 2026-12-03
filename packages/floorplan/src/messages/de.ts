/**
 * MSG-42: Grid's own words in German.
 *
 * Status: draft translation, not reviewed. Written from the English (`en.ts`) and read by no
 * person yet. A named architect is to review every line, the building terms and the label
 * first; until then this file and every word in it stays a draft. An AI is never recorded as
 * its reviewer.
 *
 * A first slice: the words every answer is wrapped in (the label, the joins, how a finding names
 * a wall, a room or an opening, a check's title and a door's size), and (SHT-41) a drawing's
 * title block, caption and north. Every key here is an English
 * key with exactly its placeholders (a test holds it). A key this file does not have yet is said
 * in English, as for any language Grid has no wording for; `docs/languages.md` lists what is left.
 * Names from the plan are never translated: they come in as values, quoted.
 */
import type { Messages } from './say'

export const STATUS = 'draft translation, not reviewed'

export const de: Partial<Messages> = {
  // --- The label, and the words lists are joined with ---------------------------------------
  label: 'Allgemeine Orientierung, nicht Ihre örtlichen Vorschriften',
  'schedule.mark.door': 'T',
  'schedule.mark.window': 'F',
  'schedule.mark.opening': 'O',
  'join.and': ' und ',
  'join.or': ' oder ',
  'join.comma': ', ',
  'join.semicolon': '; ',
  'join.commaOr': ' oder ',
  'join.commaAnd': ' und ',
  'join.space': ' ',
  'join.semicolonAnd': '; und ',

  // --- Shared parts of a finding's sentence -------------------------------------------------
  'issue.part.decimal': '{whole},{decimals}',
  'issue.part.both': '{first} {then}',
  'issue.part.error': '{error}',
  'issue.part.point': '({x}; {y})',
  'issue.part.more': '{n} weitere',
  'issue.part.mm': '{n} mm',
  'issue.part.metres': '{n} m',
  'issue.part.kilometres': '{n} km',
  'issue.part.Named.wall': 'Wand {id}',
  'issue.part.Named.room': 'Raum {id}',
  'issue.part.Named.opening': 'Öffnung {id}',
  'issue.part.Named.door': 'Tür {id}',
  'issue.part.Named.window': 'Fenster {id}',
  'issue.part.Named.line': 'Linie {id}',
  'issue.part.Named.dividingLine': 'Trennlinie {id}',
  'issue.part.named.wall': 'Wand {id}',
  'issue.part.named.room': 'Raum {id}',
  'issue.part.named.opening': 'Öffnung {id}',
  'issue.part.named.line': 'Linie {id}',
  'issue.part.ofNamed.wall': 'der Wand {id}',
  'issue.part.ofNamed.line': 'der Linie {id}',
  'issue.part.count.wall.one': 'eine Wand',
  'issue.part.count.wall.many': '{n} Wände',
  'issue.part.count.room.one': 'ein Raum',
  'issue.part.count.room.many': '{n} Räume',
  'issue.part.count.opening.one': 'eine Öffnung',
  'issue.part.count.opening.many': '{n} Öffnungen',
  'issue.part.number.startCoordinate': 'eine Koordinate ihres Anfangs',
  'issue.part.number.endCoordinate': 'eine Koordinate ihres Endes',
  'issue.part.number.centreCoordinate': 'eine Koordinate ihrer Mitte',
  'issue.part.number.thickness': 'ihre Dicke',
  'issue.part.number.height': 'ihre Höhe',
  'issue.part.number.sweep': 'ihr Öffnungswinkel',
  'issue.part.number.offset': 'ihr Versatz',
  'issue.part.number.width': 'ihre Breite',
  'issue.part.number.sill': 'ihre Brüstungshöhe',
  'issue.part.origin': 'der Ursprung',
  'issue.part.ring.room': 'Raum {room}',
  'issue.part.ring.hole': 'Aussparung {hole} von Raum {room}',
  'issue.part.Ring.room': 'Raum {room}',
  'issue.part.Ring.hole': 'Aussparung {hole} von Raum {room}',
  'issue.part.unit.feet': 'Fuß',
  'issue.part.unit.inches': 'Zoll',
  'issue.part.unit.centimetres': 'Zentimeter',
  'issue.part.unit.millimetres': 'Millimeter',
  'issue.part.inFrontOf.door': 'vor Tür {id}',
  'issue.part.inFrontOf.window': 'vor Fenster {id}',
  'issue.part.inFrontOf.opening': 'vor Öffnung {id}',
  'issue.part.inside.door': 'innerhalb von Tür {id}',
  'issue.part.inside.window': 'innerhalb von Fenster {id}',
  'issue.part.inside.opening': 'innerhalb von Öffnung {id}',
  'issue.part.the.door': 'die Tür',
  'issue.part.the.window': 'das Fenster',
  'issue.part.the.opening': 'die Öffnung',
  'issue.part.end.start': 'Anfang',
  'issue.part.end.end': 'Ende',
  'issue.part.phase.existing': 'Bestand',
  'issue.part.phase.demolished': 'Abbruch',
  'issue.part.phase.new': 'Neubau',
  'issue.part.states.both': 'vor und nach den Arbeiten',
  'issue.part.states.before': 'nur vor den Arbeiten',
  'issue.part.states.after': 'nur nach den Arbeiten',
  'issue.part.kindOf.door': 'eine Tür',
  'issue.part.kindOf.window': 'ein Fenster',
  'issue.part.kindOf.opening': 'eine Öffnung ohne Tür',
  'issue.part.kindOf.none': 'keine',
  'issue.part.column': 'Stütze {id}',
  'issue.part.column.labelled': 'Stütze {label} ({id})',
  'issue.part.bay': 'Stellplatz {id}',
  'issue.part.bay.numbered': 'Stellplatz {number} ({id})',
  'issue.part.ramp': 'Rampe {id}',
  'issue.part.ramp.named': 'Rampe {name} ({id})',

  // --- A plan check's titles and a door's size ----------------------------------------------
  'check.passage.door.width': 'Die Tür ist {size} m breit',
  'check.passage.door.height': 'Die Tür ist {size} m hoch',
  'check.passage.door.sill': 'Die Tür hat ihre Schwelle {size} m über dem Boden',
  'check.passage.opening.width': 'Die Öffnung ist {size} m breit',
  'check.passage.opening.height': 'Die Öffnung ist {size} m hoch',
  'check.passage.opening.sill': 'Die Öffnung hat ihre Brüstung {size} m über dem Boden',
  'check.roomTooSmall': '{room} ist kleiner als {minimum} m²',
  'check.roomTooSmall.many': '{rooms} sind kleiner als {minimum} m²',
  'check.title.floor-has-exit': 'Das Erdgeschoss hat mindestens einen Ausgang aus dem Gebäude',
  'check.title.room-has-door': 'Jeder Raum hat eine Tür oder eine Öffnung zu einem anderen Bereich',
  'check.title.room-reaches-exit': 'Von jedem Raum führt ein Weg zu einem Ausgang aus dem Gebäude',
  'check.title.door-leads-somewhere': 'Jede Tür führt in einen Raum oder ins Freie',
  'check.title.habitable-room-area': 'Aufenthaltsräume haben eine Mindestfläche',
  'check.title.escape-opening': 'Schlafzimmer haben ein Fenster oder eine Tür ins Freie, durch die man sich retten kann',

  // --- A drawing's title block, caption and north (SHT-41) ----------------------------------
  'sheet.months': 'JAN FEB MÄR APR MAI JUN JUL AUG SEP OKT NOV DEZ',
  'sheet.drawing.title': 'Grundriss {floor}',
  'sheet.drawing.caption.one': 'Grundriss {floor}, gezeichnet im Maßstab {scale} auf {paper}.',
  'sheet.drawing.caption.many': 'Grundriss {floor}, Geschoss {number} von {count}, gezeichnet im Maßstab {scale} auf {paper}.',
  'sheet.block.project': 'Projekt',
  'sheet.block.drawing': 'Plan',
  'sheet.block.scale': 'Maßstab',
  'sheet.block.date': 'Datum',
  'sheet.block.status': 'Status',
  'sheet.block.scaleOn': '{scale} auf {paper}',
  'sheet.status.draft': 'Vorabzug',
  'sheet.block.client': 'Bauherr',
  'sheet.block.architect': 'Architekt',
  'sheet.block.number': 'Plan-Nr.',
  'sheet.block.revision': 'Index',
  'sheet.block.phase': 'Planungsphase',
  'sheet.block.revisionDated': '{revision} vom {date}',
  'sheet.block.numberPage': '{number} ({page}/{pages})',
  'sheet.north.letter': 'N',
  'sheet.north.notStated': 'Die Nordrichtung ist im Plan nicht angegeben.',
  'sheet.scaleBar.metres': '{length} m',
  'sheet.elevations': 'Ansichten',
  'sheet.sections': 'Schnitte'
}

/**
 * MSG-43: Grid's own words in Simplified Chinese, a first slice.
 *
 * Status: draft translation, not reviewed. Written from the English (`en.ts`) and read by no
 * person yet. A named architect who reads Chinese is to review every line, the building terms and
 * the label first; until then this file and every word in it stays a draft. An AI is never
 * recorded as its reviewer.
 *
 * A first slice: the label, the words lists are joined with, the drawing's key and notes and the
 * sheet's title block. A key this file lacks is said in English (`say` falls back key by key), so
 * the file is a partial table with the same placeholders as `en.ts` for the keys it has (a test
 * holds it). Names from the plan are never translated: they come in as values, quoted. No line
 * here reads as a pass or an approval (MSG-3).
 */
import type { Messages } from './say'

export const STATUS = 'draft translation, not reviewed'

export const zh: Partial<Messages> = {
  // --- The label, and the words lists are joined with ---------------------------------------
  label: '一般性指引，并非您当地的规定',
  'join.and': '和',
  'join.or': '或',
  'join.comma': '，',
  'join.semicolon': '；',
  'join.commaOr': '，或',
  'join.commaAnd': '，以及',
  'join.space': ' ',
  'join.semicolonAnd': '；以及',

  // --- The drawing's key and notes ---------------------------------------------------------
  'drawing.notes': '说明',
  'drawing.key': '图例',
  'drawing.key.rooms': '房间',
  'drawing.key.outsideWall': '外墙',
  'drawing.key.insideWall': '内墙',
  'drawing.key.separatingWall': '分户墙',
  'drawing.key.virtual': '与相邻房间相通',
  'drawing.key.window': '窗',
  'drawing.key.door': '门及其开启方向',
  'drawing.key.above': '上方：本层之上的楼层',
  'drawing.key.assumed': '为假设，需向当事人确认',
  'drawing.key.marks': '需要查看之处，编号与检查一致',
  'drawing.faults.none': '本层没有需要查看之处。',
  'drawing.faults.some': '本层需要查看之处（{count} 处），编号与检查一致：',
  'drawing.faults.elsewhere': '其他楼层还有 {count} 处。',
  'drawing.notDrawn': '未绘制',
  'drawing.undecidedDoor': '未说明开启方向的门',

  // --- The sheet ----------------------------------------------------------------------------
  'sheet.block.project': '项目',
  'sheet.block.drawing': '图纸',
  'sheet.block.scale': '比例',
  'sheet.block.date': '日期',
  'sheet.block.status': '状态',
  'sheet.block.scaleOn': '{paper} 上 {scale}',
  'sheet.status.draft': '草稿',
  'sheet.block.client': '业主',
  'sheet.block.architect': '建筑师',
  'sheet.block.number': '图号',
  'sheet.block.revision': '版本',
  'sheet.block.phase': '阶段',
  'sheet.block.revisionDated': '{revision}（{date}）',
  'sheet.block.numberPage': '{number}（{page}/{pages}）',
  'sheet.north.letter': '北',
  'sheet.north.notStated': '图纸中未说明北向。',
  'sheet.elevations': '立面图',
  'sheet.sections': '剖面图',
  'sheet.roomSchedule': '房间表',
  'sheet.openingSchedule': '门窗表',
  'sheet.netArea': '净面积',
  'sheet.total': '合计'
}

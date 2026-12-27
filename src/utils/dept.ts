import { deptApi, type LongId, type SysDeptDTO } from '@/api'

/** 展平部门树（含所有层级） */
export function flattenDeptTree(nodes: SysDeptDTO[]): SysDeptDTO[] {
  return nodes.flatMap((node) => [node, ...(node.children ? flattenDeptTree(node.children) : [])])
}

/** 收集部门树中的全部部门 ID（去重） */
export function collectDeptIds(nodes: SysDeptDTO[]): LongId[] {
  return uniqueIds(flattenDeptTree(nodes).map((node) => node.id))
}

/** 过滤空值并按字符串形式去重，避免 Long 在 number/string 间被重复写入 */
export function uniqueIds(ids: (LongId | null | undefined)[]): LongId[] {
  const seen = new Set<string>()
  const result: LongId[] = []
  ids.forEach((id) => {
    if (id === null || id === undefined || id === '') return
    const key = String(id)
    if (seen.has(key)) return
    seen.add(key)
    result.push(id)
  })
  return result
}

/**
 * 调用后端 /sysDept/listExistingIds 校验部门 ID 有效性，
 * 返回实际存在的部门 ID 集合（按字符串归一化，便于与树节点比对）。
 */
export async function verifyExistingDeptIds(ids: LongId[]): Promise<Set<string>> {
  const distinct = uniqueIds(ids)
  if (!distinct.length) return new Set<string>()
  const existing = (await deptApi.listExistingIds(distinct)) ?? []
  return new Set(uniqueIds(existing).map(String))
}

/** 构造部门 ID -> 名称映射，用于列表展示 */
export function buildDeptNameMap(nodes: SysDeptDTO[]): Map<string, string> {
  return new Map(flattenDeptTree(nodes).map((node) => [String(node.id), node.deptName]))
}

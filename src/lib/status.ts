export type TaskStatus = 'pending' | 'converting' | 'done' | 'error'

export function statusText(status: TaskStatus): string {
  switch (status) {
    case 'pending':
      return '待处理'
    case 'converting':
      return '转换中'
    case 'done':
      return '已完成'
    case 'error':
      return '失败'
  }
}

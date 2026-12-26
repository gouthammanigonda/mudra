/** Keep pagination bounds independent of the visual control. */
export function getPageRange(page: number, pageSize: number, total: number) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (
    ![page, pageSize, total].every(Number.isSafeInteger) ||
    pageSize < 1 ||
    total < 0 ||
    page < 1 ||
    page > pages
  ) {
    throw new Error('Invalid pagination bounds');
  }
  return {
    start: total === 0 ? 0 : (page - 1) * pageSize + 1,
    end: Math.min(page * pageSize, total),
    pages,
  };
}

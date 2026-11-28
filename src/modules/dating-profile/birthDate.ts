// The original registration form stored slash dates as MM/dd/yyyy.
// New profiles use ISO; unambiguous Brazilian slash dates remain readable.
export function birthDateISO(value: string): string {
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!slash) return value;
  const [, first, second, year] = slash;
  const [month, day] = Number(first) > 12 ? [second, first] : [first, second];
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

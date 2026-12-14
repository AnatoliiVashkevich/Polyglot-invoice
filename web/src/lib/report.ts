// 📄 The report's file (server: GET /api/report, server/app_report.py), in the app's language. The rules (what goes
// in, the period, the question) are in report-rules.ts.
import { language } from '@/i18n';
import { API_URL, freshToken } from '@/lib/api';
import { REPORT_FORMATS, reportFileName, reportQuery, type ReportFormat, type ReportPart } from '@/lib/report-rules';
import { fetchFile } from '@/lib/web-download';

export type ReportFile = { blob: Blob; name: string; type: string };

export async function makeReport(on: ReportPart[], start: string, end: string, format: ReportFormat): Promise<ReportFile> {
  const token = await freshToken();
  const raw = await fetchFile(`${API_URL}/api/report?${reportQuery({ on, start, end, format, lang: language() })}`, token);
  const type = REPORT_FORMATS.find((f) => f.key === format)?.type ?? 'application/octet-stream';
  return { blob: raw.type === type ? raw : new Blob([raw], { type }), name: reportFileName(start, end, format), type };
}

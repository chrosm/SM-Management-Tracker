import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Upload, X } from 'lucide-react';
import {
  downloadHistoricalTemplate,
  ParsedHistoricalRow,
  parseHistoricalSpreadsheet,
} from '../lib/spreadsheetUtils';

interface HistoricalImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmImport: (rows: ParsedHistoricalRow[]) => Promise<{ meetingsCreated: number; tasksCreated: number }>;
}

export const HistoricalImportModal: React.FC<HistoricalImportModalProps> = ({
  isOpen,
  onClose,
  onConfirmImport,
}) => {
  const [parsedRows, setParsedRows] = useState<ParsedHistoricalRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const validCount = parsedRows.filter((r) => r.valid).length;
  const invalidCount = parsedRows.length - validCount;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setError(null);
    setFileName(file.name);
    try {
      const rows = await parseHistoricalSpreadsheet(file);
      if (rows.length === 0) {
        setError('No rows found in the uploaded spreadsheet.');
      }
      setParsedRows(rows);
    } catch {
      setError('Unable to parse spreadsheet. Please upload a valid .xlsx or .csv file.');
      setParsedRows([]);
    } finally {
      setParsing(false);
      e.target.value = '';
    }
  };

  const handleConfirm = async () => {
    if (validCount === 0) return;
    setImporting(true);
    setError(null);
    try {
      await onConfirmImport(parsedRows);
      setParsedRows([]);
      setFileName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import historical records.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="historical-import-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="historical-import-title" className="font-display text-base font-semibold text-slate-900">
              Import Historical Meetings &amp; Tasks
            </h2>
            <p className="text-xs text-slate-500">
              Upload legacy meeting summaries and follow-up action items into your dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
              <p className="text-xs font-semibold text-slate-800">1. Download Sample Template</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Columns: Meeting Title, Date, Tier, Assigned User Emails, General Summary, Task Description, Task Owner Email, Priority, Due Date, Status.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadHistoricalTemplate('xlsx')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadHistoricalTemplate('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template (.csv)</span>
                </button>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
              <p className="text-xs font-semibold text-slate-800">2. Upload Legacy Records</p>
              <p className="text-xs text-slate-500">
                Rows sharing the same Meeting Title, Date, and Tier are grouped into one meeting with multiple linked tasks.
              </p>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{parsing ? 'Parsing...' : 'Select .xlsx / .csv File'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {fileName && <p className="text-xs text-slate-600 truncate">Loaded: {fileName}</p>}
            </div>
          </div>

          {error && (
            <div className="border border-red-200 bg-red-50 rounded-lg px-4 py-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800">
                  Import Preview ({parsedRows.length} rows)
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-emerald-700">{validCount} valid</span>
                  {invalidCount > 0 && (
                    <span className="text-red-600 font-medium">{invalidCount} invalid</span>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <th className="py-2.5 px-3">Row</th>
                      <th className="py-2.5 px-3">Meeting Title &amp; Date</th>
                      <th className="py-2.5 px-3">Tier</th>
                      <th className="py-2.5 px-3">Task Description</th>
                      <th className="py-2.5 px-3">Owner</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.map((r) => (
                      <tr key={r.rowNumber} className={r.valid ? 'bg-white' : 'bg-red-50/60'}>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">{r.rowNumber}</td>
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-slate-900">{r.meetingTitle}</p>
                          <p className="font-mono tabular-nums text-slate-500">{r.date}</p>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{r.tier}</td>
                        <td className="py-2.5 px-3 text-slate-700 max-w-xs truncate">
                          {r.taskDescription || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{r.taskOwnerEmail || '—'}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{r.status}</td>
                        <td className="py-2.5 px-3">
                          {r.valid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Valid</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-start gap-1 text-red-700">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{r.errors.join('; ')}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={validCount === 0 || importing}
            onClick={handleConfirm}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
          >
            {importing ? 'Importing Records...' : `Import ${validCount} Valid Row${validCount === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>
  );
};

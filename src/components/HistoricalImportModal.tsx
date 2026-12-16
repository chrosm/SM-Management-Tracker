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
      className="fixed inset-0 z-50 bg-[#271c3b]/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="historical-import-title"
    >
      <div className="bg-white border border-[#e9e3f3] rounded-[20px] shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e9e3f3] flex items-center justify-between gap-4">
          <div>
            <h2 id="historical-import-title" className="text-base font-bold text-[#271c3b]">
              Import Historical Meetings &amp; Tasks
            </h2>
            <p className="text-xs text-[#655b76]">
              Upload legacy meeting summaries and follow-up action items into your dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 flex items-center justify-center text-[#655b76] hover:text-[#271c3b] rounded-lg bg-[#f6f1ff] hover:bg-[#e5d9fa] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-[#e9e3f3] rounded-2xl p-4 bg-[#faf7ff] space-y-3">
              <p className="text-xs font-bold text-[#271c3b]">1. Download Sample Template</p>
              <p className="text-xs text-[#655b76] leading-relaxed">
                Columns: Meeting Title, Date, Tier, Assigned User Emails, General Summary, Task Description, Task Owner Email, Priority, Due Date, Status.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadHistoricalTemplate('xlsx')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#5b2cd1] bg-[#f0eaff] hover:bg-[#e5d9fa] rounded-xl transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadHistoricalTemplate('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#5b2cd1] bg-[#f0eaff] hover:bg-[#e5d9fa] rounded-xl transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template (.csv)</span>
                </button>
              </div>
            </div>

            <div className="border border-[#e9e3f3] rounded-2xl p-4 bg-[#faf7ff] space-y-3">
              <p className="text-xs font-bold text-[#271c3b]">2. Upload Legacy Records</p>
              <p className="text-xs text-[#655b76]">
                Rows sharing the same Meeting Title, Date, and Tier are grouped into one meeting with multiple linked tasks.
              </p>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5728c4] rounded-xl shadow-[0_6px_16px_rgba(105,54,220,0.28)] transition-colors cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{parsing ? 'Parsing...' : 'Select .xlsx / .csv File'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {fileName && <p className="text-xs text-[#655b76] truncate">Loaded: {fileName}</p>}
            </div>
          </div>

          {error && (
            <div className="border border-rose-200 bg-rose-50 rounded-xl px-4 py-3 text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#271c3b]">
                  Import Preview ({parsedRows.length} rows)
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-[#11654c] font-semibold">{validCount} valid</span>
                  {invalidCount > 0 && (
                    <span className="text-[#b52762] font-semibold">{invalidCount} invalid</span>
                  )}
                </div>
              </div>

              <div className="border border-[#e9e3f3] rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#e9e3f3] bg-[#faf7ff] text-[#6e6088]">
                      <th className="py-2.5 px-3">Row</th>
                      <th className="py-2.5 px-3">Meeting Title &amp; Date</th>
                      <th className="py-2.5 px-3">Tier</th>
                      <th className="py-2.5 px-3">Task Description</th>
                      <th className="py-2.5 px-3">Owner</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0eaf9]">
                    {parsedRows.map((r) => (
                      <tr key={r.rowNumber} className={r.valid ? 'bg-white' : 'bg-rose-50/70'}>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[#655b76]">{r.rowNumber}</td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-[#271c3b]">{r.meetingTitle}</p>
                          <p className="font-mono tabular-nums text-[#655b76]">{r.date}</p>
                        </td>
                        <td className="py-2.5 px-3 text-[#473b5d] whitespace-nowrap">{r.tier}</td>
                        <td className="py-2.5 px-3 text-[#473b5d] max-w-xs truncate">
                          {r.taskDescription || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#655b76]">{r.taskOwnerEmail || '—'}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{r.status}</td>
                        <td className="py-2.5 px-3">
                          {r.valid ? (
                            <span className="inline-flex items-center gap-1 text-[#11654c] font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Valid</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-start gap-1 text-[#b52762]">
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

        <div className="px-6 py-4 border-t border-[#e9e3f3] bg-[#faf7ff] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-[#5b4c72] bg-white border border-[#e5d9fa] rounded-xl hover:bg-[#f6f1ff] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={validCount === 0 || importing}
            onClick={handleConfirm}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5728c4] disabled:opacity-40 rounded-xl shadow-[0_6px_16px_rgba(105,54,220,0.28)] transition-colors cursor-pointer"
          >
            {importing ? 'Importing Records...' : `Import ${validCount} Valid Row${validCount === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>
  );
};

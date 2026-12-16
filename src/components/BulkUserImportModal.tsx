import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Upload, X } from 'lucide-react';
import {
  downloadUserTemplate,
  ParsedUserRow,
  parseUserSpreadsheet,
} from '../lib/spreadsheetUtils';

interface BulkUserImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmImport: (rows: ParsedUserRow[]) => Promise<number>;
}

export const BulkUserImportModal: React.FC<BulkUserImportModalProps> = ({
  isOpen,
  onClose,
  onConfirmImport,
}) => {
  const [parsedRows, setParsedRows] = useState<ParsedUserRow[]>([]);
  const [fileName, setFileName] = useState<string>('');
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
      const rows = await parseUserSpreadsheet(file);
      if (rows.length === 0) {
        setError('No data rows found in the uploaded spreadsheet.');
      }
      setParsedRows(rows);
    } catch {
      setError('Unable to parse file. Please upload a valid .xlsx or .csv file.');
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
      setError(err instanceof Error ? err.message : 'Unable to import users.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-user-import-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="bulk-user-import-title" className="font-display text-base font-semibold text-slate-900">
              Bulk Import Users &amp; Access Permissions
            </h2>
            <p className="text-xs text-slate-500">
              Download the template, fill in roles and direct reports, and preview before applying.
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
          {/* Step 1: Template Download & Upload Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
              <p className="text-xs font-semibold text-slate-800">1. Download Sample Template</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Columns: Full Name, Email, Role (Admin/C-Team/Manager), Department, CanCreateMeetings, CanViewCTeamConfidential, AssignedDirectReports.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadUserTemplate('xlsx')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadUserTemplate('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template (.csv)</span>
                </button>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
              <p className="text-xs font-semibold text-slate-800">2. Upload Filled Spreadsheet</p>
              <p className="text-xs text-slate-500">
                Supports Excel (.xlsx, .xls) and CSV (.csv). Existing emails will be updated.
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
              {fileName && (
                <p className="text-xs text-slate-600 truncate">Loaded: {fileName}</p>
              )}
            </div>
          </div>

          {error && (
            <div className="border border-red-200 bg-red-50 rounded-lg px-4 py-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Step 2: Validation Preview Table */}
          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800">
                  Validation Preview ({parsedRows.length} rows)
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-emerald-700">{validCount} valid</span>
                  {invalidCount > 0 && (
                    <span className="text-red-600 font-medium">{invalidCount} invalid (will be skipped)</span>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <th className="py-2.5 px-3">Row</th>
                      <th className="py-2.5 px-3">Full Name &amp; Email</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Department</th>
                      <th className="py-2.5 px-3">Create Mtgs</th>
                      <th className="py-2.5 px-3">C-Team Conf.</th>
                      <th className="py-2.5 px-3">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.map((r) => (
                      <tr key={r.rowNumber} className={r.valid ? 'bg-white' : 'bg-red-50/60'}>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">{r.rowNumber}</td>
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-slate-900">{r.fullName}</p>
                          <p className="text-slate-500">{r.email || '—'}</p>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{r.role}</td>
                        <td className="py-2.5 px-3 text-slate-600">{r.department || '—'}</td>
                        <td className="py-2.5 px-3">{r.canCreateMeetings ? 'Yes' : 'No'}</td>
                        <td className="py-2.5 px-3">{r.canViewCTeamConfidential ? 'Yes' : 'No'}</td>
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
            {importing ? 'Importing Users...' : `Import ${validCount} Valid User${validCount === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>
  );
};

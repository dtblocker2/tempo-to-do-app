import { Capacitor, registerPlugin } from '@capacitor/core';

export interface AccentOption {
  id: string;
  label: string;
  value: string;
  deep: string;
}

export const ACCENTS: AccentOption[] = [
  { id: 'indigo', label: 'Indigo', value: '#4f6ef7', deep: '#3a55d9' },
  { id: 'violet', label: 'Violet', value: '#7c5cff', deep: '#6346e6' },
  { id: 'emerald', label: 'Emerald', value: '#0e9f76', deep: '#0b8261' },
  { id: 'coral', label: 'Coral', value: '#ef6a5b', deep: '#d95345' },
  { id: 'amber', label: 'Amber', value: '#d98a12', deep: '#b8730b' },
  { id: 'rose', label: 'Rose', value: '#db4b8a', deep: '#be3873' },
];

export const getAccent = (id: string): AccentOption => ACCENTS.find((a) => a.id === id) ?? ACCENTS[0];

interface TempoFilePlugin {
  shareFile(options: { filename: string; mime: string; base64: string }): Promise<unknown>;
}

const TempoFile = registerPlugin<TempoFilePlugin>('TempoFile');

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Share or save a data URL (for example a PNG card made on a canvas). */
export function downloadDataUrl(filename: string, dataUrl: string) {
  const match = /^data:([^;]+);base64,(.*)$/.exec(dataUrl);
  if (!match) return;
  const [, mime, base64] = match;
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('TempoFile')) {
    void TempoFile.shareFile({ filename, mime, base64 }).catch(() => undefined);
    return;
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadFile(filename: string, content: string, type = 'application/json') {
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('TempoFile')) {
    // Android WebView cannot download blob links. Open the system save/share sheet instead.
    const mime = type.split(';')[0] || 'application/octet-stream';
    void TempoFile.shareFile({ filename, mime, base64: utf8ToBase64(content) }).catch(() => undefined);
    return;
  }
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

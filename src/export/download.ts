import { text as t } from "../data/messages";
/** Invoke from a user gesture. Keep the URL alive long enough for mobile download handlers. */
export function downloadFile(file: File): void {
    const url = URL.createObjectURL(file), link = document.createElement("a");
    link.href = url; link.download = file.name; link.hidden = true; document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function canShareFile(file: File): boolean {
    try { return !!navigator.share && !!navigator.canShare?.({ files: [file] }); } catch { return false; }
}
export async function shareFile(file: File): Promise<void> {
    if (!canShareFile(file)) throw new Error(t("errors.shareUnavailable"));
    await navigator.share({ files: [file], title: file.name });
}

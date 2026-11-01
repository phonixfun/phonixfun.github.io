export function assetPath(asset: string): string {
    let root = process.env.PUBLIC_URL ?? "";
    // Development assets come from this checkout even when .env names the deployed host.
    if (process.env.NODE_ENV === "development" && /^https?:/.test(root)) root = new URL(root).pathname;
    const trailing = root.endsWith("/") || root.endsWith("\\");
    if (trailing) root = root.slice(0, -1);
    const leading = asset.startsWith("/") || asset.startsWith("\\");
    if (!leading) asset = `/${asset}`;
    return `${root}${asset}`;
}

export function publicUrl(): string {
    return process.env.PUBLIC_URL ?? "";
}

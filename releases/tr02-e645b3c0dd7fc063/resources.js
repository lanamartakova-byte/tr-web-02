// Each successful resource is validated once and retained across rounds/retries.
export function deadline(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label + " timed out")), ms);
    Promise.resolve(promise).then(value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); });
  });
}

export class Resources {
  constructor(THREE, base) {
    this.THREE = THREE;
    this.base = base;
    this.entries = new Map();
  }
  texture(path, critical, configure) {
    const texture = new this.THREE.Texture();
    texture.colorSpace = this.THREE.SRGBColorSpace;
    this.entries.set(path, { path, critical, texture, configure, ready: false });
    this.load(this.entries.get(path));
    return texture;
  }
  displayed(image) {
    const key = "dom:" + this.entries.size;
    this.entries.set(key, { image, path: image.getAttribute("src"), critical: true, ready: false });
    this.load(this.entries.get(key));
  }
  load(entry) {
    if (entry.ready) return Promise.resolve();
    if (entry.pending) return entry.pending;
    entry.pending = this.attempts(entry).finally(() => { entry.pending = null; });
    // Optional scenery may fail without an unhandled rejection or blocking Start.
    entry.pending.catch(() => {});
    return entry.pending;
  }
  async attempts(entry) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const reuseDisplayedRequest = entry.image && !entry.started;
        entry.started = true;
        const image = entry.image || new Image();
        const url = entry.image ? entry.image.src.split("?")[0] : new URL(entry.path, this.base).href;
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => finish(new Error("Image request timed out")), 8000);
          function finish(error) {
            clearTimeout(timer); image.removeEventListener("load", loaded); image.removeEventListener("error", failed);
            error ? reject(error) : resolve();
          }
          function loaded() { finish(image.naturalWidth > 0 ? null : new Error("Empty image")); }
          function failed() { finish(new Error("Image request failed")); }
          image.addEventListener("load", loaded); image.addEventListener("error", failed);
          // Keep the browser's existing displayed-image request on the first attempt.
          if (attempt || !reuseDisplayedRequest || !image.getAttribute("src")) image.src = url + (attempt || (entry.image && !reuseDisplayedRequest) ? "?retry=" + Date.now() : "");
          if (image.complete) image.naturalWidth > 0 ? loaded() : failed();
        });
        if (typeof image.decode === "function") await deadline(image.decode(), 4000, "Image decoding");
        if (!image.naturalWidth || !image.naturalHeight) throw new Error("Invalid image dimensions");
        if (entry.texture) {
          entry.texture.image = image;
          if (entry.configure) entry.configure(entry.texture);
          entry.texture.needsUpdate = true;
        }
        entry.ready = true;
        entry.error = null;
        return;
      } catch (error) { entry.error = error; }
    }
    throw entry.error;
  }
  critical() {
    return Promise.all([...this.entries.values()].filter(entry => entry.critical).map(entry => this.load(entry)));
  }
}

import { Capacitor } from "@capacitor/core";
import { forget } from "../store";
import { ask } from "../server";

export const siteHost = () => new URL(process.env.APP_API_URL!).host;

/** A phone app has no downloads folder of its own: the file goes to the share sheet. */
export async function saveMyData(): Promise<void> {
  const text = JSON.stringify(await ask("export"), null, 2);
  const name = "repup-data.json";
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ files: [uri] }).catch(() => undefined); // closing the sheet is not a failure
  await Filesystem.deleteFile({ path: name, directory: Directory.Cache }).catch(() => undefined);
}

export const forgetDevice = forget;

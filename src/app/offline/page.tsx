import { OfflineNotebooks } from "@/components/notebooks/offline";

export const metadata = { title: "מחברות בלי אינטרנט", robots: { index: false } };

/** Kept on the device by public/sw.js and shown when the site can't be reached. It holds no personal data: that is read on the device. */
export default function OfflinePage() {
  return <OfflineNotebooks />;
}

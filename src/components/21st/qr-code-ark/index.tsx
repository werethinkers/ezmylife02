// Adapted from 21st.dev: QR Code — https://21st.dev/@designali-in/components/qr-code
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import { QrCode } from "@ark-ui/react/qr-code";

export default function Basic() {
  return (
    <QrCode.Root
      value="https://tarkui.com"
      className="flex items-center justify-center"
    >
      <QrCode.Frame className="w-32 h-32 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-2">
        <QrCode.Pattern className="fill-gray-900 dark:fill-white" />
      </QrCode.Frame>
    </QrCode.Root>
  );
}

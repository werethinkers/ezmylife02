// WhatsApp text (retest B036): list markers and bold labels come out clean.
import assert from "node:assert/strict";
import { forWhatsApp } from "./files";
assert.equal(
  forWhatsApp("### Email 1\n*   **Subject lines:** Still thinking?\n-   **Preview text:** Your cart\n* **Body:** Hi\n**Button text:** Shop now"),
  "*Email 1*\n• *Subject lines:* Still thinking?\n• *Preview text:* Your cart\n• *Body:* Hi\n*Button text:* Shop now",
);
assert.equal(forWhatsApp("**A** and **B** then ****"), "*A* and *B* then");
console.log("whatsapp text tests ok");

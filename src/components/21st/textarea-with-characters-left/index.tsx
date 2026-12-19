// Adapted from 21st.dev: Textarea with characters left — https://21st.dev/@shadcnspace/components/textarea-with-characters-left
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import { useState } from "react";

import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";

export const title = "Textarea with Character Count";

const TextareaWithCharacterCount = () => {
  const [value, setValue] = useState("");
  const maxLength = 150;

  return (
    <div className="flex w-full max-w-md flex-col gap-2">
      <Label htmlFor="message">Message</Label>
      <Textarea
        className="bg-background"
        id="message"
        maxLength={maxLength}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Share your message here !"
        value={value}
      />
      <p className={`text-right text-sm text-muted-foreground ${value.length === maxLength ? 'text-teal-500' : ''}`}>
        {value.length}/{maxLength}
      </p>
    </div>
  );
};

export default TextareaWithCharacterCount;

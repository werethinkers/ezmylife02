// Adapted from 21st.dev: Label with Character Counter — https://21st.dev/@cnippet-dev/components/v-label-8
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import { useState } from "react";

import { Field } from "@/components/21st/_ui/field";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export default function Pattern() {
  const [length, setLength] = useState(0);

  return (
    <Field className="w-full max-w-xs">
      <Label className="justify-between" htmlFor="label-counter">
        Bio
        <span className="text-muted-foreground">{length}/200</span>
      </Label>
      <Textarea
        id="label-counter"
        maxLength={200}
        onChange={(e) => setLength(e.target.value.length)}
        placeholder="Tell us about yourself…"
      />
    </Field>
  );
}

// Adapted from 21st.dev: Textarea Character Counter — https://21st.dev/@coss.com/components/p-textarea-11
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import { useState } from "react";
import { Field, FieldDescription } from "@/components/21st/_ui/field";
import { Textarea } from "./ui/textarea";

export default function Particle() {
  const maxLength = 280;
  const [value, setValue] = useState("");

  return (
    <Field>
      <Textarea
        aria-label="Message"
        maxLength={maxLength}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Type your message here"
        value={value}
      />
      <FieldDescription>
        <span className="tabular-nums">{maxLength - value.length}</span>{" "}
        characters left
      </FieldDescription>
    </Field>
  );
}

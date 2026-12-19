// Adapted from 21st.dev: Switch With Description — https://21st.dev/@sean0205/components/switch-with-description
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@/components/21st/_ui/field";
import { Switch } from "./ui/switch";

export function Pattern() {
  return (
    <div className="flex items-center justify-center">
      <FieldLabel htmlFor="switch-with-desc" className="w-full max-w-xs">
        <Field orientation="horizontal">
          <FieldContent>
            <FieldTitle>Share across devices</FieldTitle>
            <FieldDescription>
              Focus is shared across devices, and turns off when you leave the
              app.
            </FieldDescription>
          </FieldContent>
          <Switch id="switch-with-desc" />
        </Field>
      </FieldLabel>
    </div>
  );
}
export default Pattern;

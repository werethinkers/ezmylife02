// Adapted from 21st.dev: Icon Card Radio Group — https://21st.dev/@sean0205/components/c-radio-group-11
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import {
  Field,
  FieldLabel,
  FieldTitle,
} from "@/components/21st/_ui/field";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import {
  CircleDollarSignIcon,
  FileTextIcon,
  CreditCardIcon,
  ChartNoAxesColumnDecreasingIcon,
} from "lucide-react";

const items = [
  {
    title: "Payments",
    description: "Receive payments from your customers",
    value: "payments",
    icon: <CircleDollarSignIcon aria-hidden="true" className="size-4" />,
  },
  {
    title: "Invoices",
    description: "Create and send invoices to your customers",
    value: "invoices",
    icon: <FileTextIcon aria-hidden="true" className="size-4" />,
  },
  {
    title: "Billing",
    description: "Manage your billing and subscriptions",
    value: "billing",
    icon: <CreditCardIcon aria-hidden="true" className="size-4" />,
  },
  {
    title: "Reports",
    description: "View your reports and analytics",
    value: "reports",
    icon: (
      <ChartNoAxesColumnDecreasingIcon aria-hidden="true" className="size-4" />
    ),
  },
];

function IconRadioGroup() {
  return (
    <RadioGroup
      defaultValue="payments"
      className="grid w-full max-w-xs grid-cols-2 gap-4"
    >
      {items.map((item) => (
        <FieldLabel
          key={item.value}
          htmlFor={item.value}
          className="relative p-0!"
        >
          <Field orientation="horizontal">
            <div className="absolute top-3 right-3">
              <RadioGroupItem value={item.value} id={item.value} />
            </div>
            <FieldTitle className="flex flex-col items-start">
              <div className="bg-background border-border rounded-2xl flex shrink-0 items-center justify-center border p-2 shadow-sm shadow-black/5">
                {item.icon}
              </div>
              <div className="flex flex-col items-start gap-0.5">
                <span className="text-sm font-semibold">{item.title}</span>
                <span className="text-muted-foreground text-xs">
                  {item.description}
                </span>
              </div>
            </FieldTitle>
          </Field>
        </FieldLabel>
      ))}
    </RadioGroup>
  );
}

export default IconRadioGroup;

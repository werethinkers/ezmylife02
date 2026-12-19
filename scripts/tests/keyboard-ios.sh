#!/bin/bash
# From repo root on a Mac with Xcode. No signing, provisioning or paid requests.
set -eu
controller=ios/App/Keyboard/KeyboardViewController.swift
shared=ios/App/Shared/EzyShared.swift
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
{
    echo "import Foundation"
    sed -n '/^enum EzyText {/,/^}/p' "$shared"
    echo "enum EzyMatch {"
    sed -n '/^    static func command(in before:/,/^    }$/p' "$shared"
    echo "}"
    sed -n '/^    private struct Draft: Equatable {/,/^    }$/p' "$controller" | sed 's/private struct Draft/struct Draft/'
    sed -n '/^    private struct InvoiceLine {/,/^    }$/p' "$controller" | sed 's/private struct InvoiceLine/struct InvoiceLine/'
    cat <<'SWIFT'
let id = UUID()
let draft = Draft(document: id, before: "  Hi 👨‍👩‍👦   /pr", selection: nil, after: "rest")
let edit = draft.replacement("Hello")
precondition(draft.source == "Hi 👨‍👩‍👦")
precondition(edit.remove == "Hi 👨‍👩‍👦   /pr".count && edit.insert == "Hello   ")
precondition(String(draft.before!.dropLast(edit.remove)) + edit.restore == draft.before!)
let chosen = Draft(document: id, before: "Dear ", selection: " दोस्त ", after: "!")
let swap = chosen.replacement("मित्र")
precondition(swap.remove == 0 && swap.insert == " मित्र " && swap.restore == " दोस्त ")
precondition(draft != Draft(document: UUID(), before: draft.before, selection: nil, after: "rest"))
precondition(draft != Draft(document: id, before: draft.before, selection: nil, after: "new"))
precondition(chosen != Draft(document: id, before: "Dear ", selection: nil, after: "!"))
precondition(EzyText.prompts(#"{"items":[{"title":"Brief","prompt":"Send it."}]}"#) == "Brief\nSend it.")
precondition(EzyText.prompts("[bad") == "")
precondition(EzyText.prompts("https://example.org") == "https://example.org")
// Two units at ₹450 with 5% GST and no discount: ₹945 (review and PDF use the same rule).
let tote = InvoiceLine(name: "Cotton tote bag", qty: 2, rate: 450, discountPct: 0, taxPct: 5)
precondition(abs(tote.taxable - 900) < 0.001 && abs(tote.taxAmt - 45) < 0.001 && abs(tote.total - 945) < 0.001)
let discounted = InvoiceLine(name: "Mug", qty: 4, rate: 250, discountPct: 10, taxPct: 18)
precondition(abs(discounted.total - 1062) < 0.001)
// Undo after Replace restores the shortcut and the whitespace exactly.
let quote = Draft(document: id, before: "pls send the quote by friday /", selection: nil, after: "")
let swapQuote = quote.replacement("Could you please send the quote by Friday?")
precondition(swapQuote.insert == "Could you please send the quote by Friday? " && swapQuote.restore == "pls send the quote by friday /")
print("PASS: draft boundaries, undo input, changed context, invoice totals and PromptMaster responses")
SWIFT
} > "$tmp/main.swift"
xcrun swift "$tmp/main.swift"
xcrun --sdk iphonesimulator swiftc -typecheck -swift-version 5 -application-extension \
    -sdk "$(xcrun --sdk iphonesimulator --show-sdk-path)" \
    -target "$(uname -m)-apple-ios15.0-simulator" "$shared" "$controller"

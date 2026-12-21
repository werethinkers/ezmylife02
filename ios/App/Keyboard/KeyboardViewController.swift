import UIKit
import UniformTypeIdentifiers
import ImageIO
import CoreImage
import Vision
import PDFKit
import Photos
import AudioToolbox

/*
 * The EZYOURLIFE keyboard: a normal iPhone-style keyboard with one strip on top.
 *
 * Type "/" (or "\") and a few letters in any app, and the strip shows your shortcuts and Ezyourlife apps:
 *   /pm             -> tap "pm" and its text replaces "/pm"
 *   /invo           -> tap "Proforma Invoice": a details card opens with your saved business details filled in
 *   / + the mic     -> say "proforma invoice for Rahul Traders, 2 chairs at 1500": the card opens filled from your words
 * On the card: tap a box to type in it (or say more after the command), then Generate: the result replaces the command.
 * A result made with Siri or the Action Button ("Ask EZYOURLIFE") shows first, ready to tap in.
 *
 * Apple rules this follows: a keyboard can't record audio itself (iOS's own dictation mic types into the
 * box, and the card reads what it typed; Siri is the hands-free way),
 * needs "Allow Full Access" to reach the internet and the app's shared data, and can't put a photo
 * straight into another app's box (images are copied for the person to paste).
 * Shared code: ios/App/Shared/EzyShared.swift. Guide: docs/ios-keyboard.md.
 */
final class KeyboardViewController: UIInputViewController, UIDocumentPickerDelegate {

    // MARK: Layout state

    private enum Page { case letters, numbers, symbols }
    private enum Shift { case off, once, locked }

    private var page: Page = .letters
    private var shift: Shift = .once
    private var lastShiftTap = Date.distantPast
    private var lastSpaceTap = Date.distantPast

    private let strip = UIScrollView()
    private let stripStack = UIStackView()
    private let keysStack = KeysStack()
    /// What the keys were last drawn for; they are redrawn only when this changes, not on every press.
    private var keysSignature = ""
    /// The shift state the key faces were last drawn for (shift changes after nearly every capital, so it must be cheap).
    private var facesShift: Shift = .once
    private var facesPage: Page = .letters
    /// What the strip was last drawn for, for the same reason.
    private var stripSignature = ""
    private var heightConstraint: NSLayoutConstraint?

    private var deleteTimer: Timer?
    private var deleteRepeats = 0
    private var calloutHideWorkItem: DispatchWorkItem?

    // MARK: Strip state

    private var appResults: [EzyApp] = []
    private var lastQuery = ""
    private var searchTask: Task<Void, Never>?
    private var busy: String?
    private var notice: String?

    // MARK: "/" panel tabs (Apps, Rephrase, Designs)

    private enum PickerTab: String, CaseIterable { case apps = "Apps", rephrase = "Rephrase", designs = "Designs" }
    private var pickerTab: PickerTab = .apps
    /// The Apps / Rephrase / Designs panel above the keys: opened from the strip, or by typing "/".
    private var hubOpen = false
    /// Closed with × while a "/command" was still in the box: stay closed until it is gone.
    private var hubDismissed = false
    private var searchFailed = false
    /// The draft preview in Rephrase, updated in place while typing instead of rebuilding the panel.
    private weak var draftLabel: UILabel?
    private var rewriteID: UUID?
    private var rewriteTask: Task<Void, Never>?
    private var rewriteDraft: Draft?
    /// What Replace swapped out, so Undo can put it back.
    private var undo: (expected: Draft, inserted: String, original: String)?
    private enum RephraseState {
        case picking
        case busy(style: String)
        case result(style: String, text: String)
        case failed(style: String?, message: String)
    }
    /// Shown inside the Rephrase panel (not the strip) when Replace or Undo refused because the draft moved.
    private var rephraseWarning: String?
    /// What a rewrite last cost (from the server's answer), shown on the style buttons and Regenerate.
    private var rephraseCost: Int {
        get { (EzyShared.store.object(forKey: "price.rephrase") as? Int) ?? 2 }
        set { EzyShared.store.set(newValue, forKey: "price.rephrase") }
    }
    /// A website-only app the person tapped: shown with a deliberate Copy link, the message left as it is.
    private var webOnlyApp: EzyApp?
    private var webOnlyCopied = false
    private var rephraseState: RephraseState = .picking
    /// `option` matches one of the "rephrase" app's "style" choices exactly (src/apps/defs/content-ai.tsx)
    /// — the server picks its instructions from that string, not from anything sent in free text.
    private static let rephraseStyles: [(name: String, symbol: String, option: String)] = [
        ("Rephrase as Tweet", "bird", "A short, punchy tweet"),
        ("Make it Confident", "flame", "More confident and assertive"),
        ("Make it Casual", "face.smiling", "More casual and friendly"),
        ("Improve Writing", "sparkles", "Clearer, better writing, same meaning"),
        ("Fix Spelling & Grammar", "checkmark.seal", "Just fix spelling and grammar"),
    ]

    // MARK: Instant card (pre-made cards / websites) state

    private struct InstantCardState {
        var card: EzyCard
        var theme: String
        var sender: String = ""
        var recipient: String = ""
        var message: String = ""
        var editingField: String? = nil  // "sender" | "recipient" | "message"
        var editBaseline: String = ""
        var submitting: Bool = false
        var generatedLink: String? = nil
        /// Live price in credits (GET /v1/cards), nil until it arrives.
        var price: Int? = nil
        /// A failed publish, shown inside the form.
        var error: String? = nil
        var copied = false
        /// The chosen photo, already shrunk and ready to send ("data:image/jpeg;base64,…"). Optional on every design.
        var photo: String? = nil
    }
    private var instantCard: InstantCardState?
    /// Designs left with Back keep their edits until the keyboard closes.
    private var instantDrafts: [String: InstantCardState] = [:]
    /// True while the recent-photos grid is showing in place of the design's form.
    private var pickingInstantPhoto = false

    // MARK: Details card state

    /// The app chosen for the command, with its boxes, while the person checks them before it runs.
    private struct Card {
        var plan: EzyPlan
        var app: EzyApp
        var fields: [EzyField]
        var values: [String: String]
        var fromProfile: Set<String>
        var edited: Set<String> = []
        var commandText: String
        var startedWithSlash = false
        /// "text" (typed into the chat) or "pdf" (a PDF copied for pasting). Only for apps that answer in words.
        var format: String = "text"
        var offersPDF: Bool { !["device", "image", "images", "coach"].contains(app.mode ?? "") && coach == nil }
        /// A coaching session in progress: its ticket and the conversation so far.
        var coach: Coach?

        // MARK: Multi-step wizard (Raycast-style): a Card with more than one section walks through them
        // one at a time instead of showing every box on one long scrolling screen.
        /// Which section is showing: 0..<sectionNames.count is a field section, sectionNames.count is Review.
        var step: Int = 0
        /// Tells new "+ Add item" boxes apart from the ones a plan already filled in ("i1", "i2"…).
        var itemSeq: Int = 0
        /// The sections a plan's boxes are grouped into, in the order they were first seen. One name only
        /// (every box with no `section`, or every box sharing the same one) means "show it as one screen",
        /// exactly as before — the wizard only appears for an app whose plan actually has more than one.
        var sectionNames: [String] {
            var seen: [String] = []
            for f in fields {
                let s = f.section ?? "Details"
                if !seen.contains(s) { seen.append(s) }
            }
            return seen
        }
        var isWizard: Bool { sectionNames.count > 1 }
        func fields(inSection name: String) -> [EzyField] { fields.filter { ($0.section ?? "Details") == name } }
    }
    private struct Coach {
        var ticket: String
        var messages: [[String: String]]
        var waiting = false
    }
    private static let replyKey = "__reply"
    private static let promptKey = "__prompt"
    // Short enough to fit the strip on a small iPhone.
    private static let pasteImage = "✓ Image copied · hold the message box › Paste"
    private static let pastePDF = "✓ PDF copied · hold the message box › Paste"
    private var card: Card?
    private var editingKey: String? {
        didSet { editBaseline = textDocumentProxy.documentContextBeforeInput ?? "" }
    }
    /// The app's text before the cursor when a box started being edited: anything iOS dictation adds after it
    /// belongs to that box, not to the chat.
    private var editBaseline = ""
    /// The photo box whose picker (recent photos from the library) is showing in the card.
    private var pickingKey: String?
    /// Photos ticked so far when a box takes several photos.
    private var pickedAssets: [PHAsset] = []
    private var photoLimit: Int {
        switch card?.app.id {
        case "ocr": return 3
        case "auto-text-extractor": return 4
        case "advance-text-extractor": return 6
        default: return 10
        }
    }
    private var pickingMany: Bool {
        guard let key = pickingKey else { return false }
        return card?.fields.first(where: { $0.key == key })?.type == "images"
    }
    private let cardView = UIView()
    /// Above the keys: the app picker after "/", or the one-box editor while a box is being typed into.
    private let panel = UIView()
    private var panelHeight: NSLayoutConstraint?
    /// What a run made (a picture, several, or a PDF), shown until the person closes it.
    private struct Outcome {
        var app: EzyApp
        var headline: String
        var preview: UIImage?
        var count: Int
        var charged: Int?
        /// A PDF saved for Files (keyboard: App Group, moved to the Files folder when the app next opens).
        var pdfFile: URL?
        var files: ExportFiles?
        var exportMessage: String?
    }
    private var outcome: Outcome? {
        didSet { outcomeContext = outcome == nil ? nil : textDocumentProxy.documentContextBeforeInput ?? "" }
    }
    /// So applyMode can tell "the result just arrived/left" apart from "still typing into a field",
    /// and only crossfade the former — like Raycast's busy-spinner-to-result swap.
    private var wasShowingOutcome = false
    /// Whether the card is (or is animating to be) on screen.
    private var cardShown = false
    /// The form's scroll position, kept across redraws of the same app and step (typing, choosing a lower option).
    private weak var cardScroll: UIScrollView?
    private var cardScrollToken = ""
    /// The box just edited: scrolled into view when the form comes back from the one-box editor.
    private var focusKey: String?
    /// The text before the cursor when the result showed; when it changes (the person pasted), the panel closes.
    private var outcomeContext: String?
    private var planTask: Task<Void, Never>?
    private var suggestion: (text: String, plan: EzyPlan)?
    private var plannedText = ""
    private var lastWordCount = 0

    // MARK: Colours (Raycast-inspired contrast & crisp iOS surfaces)

    private var dark: Bool {
        textDocumentProxy.keyboardAppearance == .dark || traitCollection.userInterfaceStyle == .dark
    }
    private var letterKeyColor: UIColor { dark ? UIColor(red: 0.22, green: 0.22, blue: 0.24, alpha: 1) : .white }
    private var letterPressedColor: UIColor { dark ? UIColor(red: 0.32, green: 0.32, blue: 0.35, alpha: 1) : UIColor(red: 0.88, green: 0.89, blue: 0.92, alpha: 1) }
    private var functionKeyColor: UIColor { dark ? UIColor(red: 0.15, green: 0.15, blue: 0.17, alpha: 1) : UIColor(red: 0.72, green: 0.74, blue: 0.78, alpha: 1) }
    private var functionPressedColor: UIColor { dark ? UIColor(red: 0.25, green: 0.25, blue: 0.28, alpha: 1) : .white }
    private var keyTextColor: UIColor { dark ? .white : .black }
    private var chipColor: UIColor { dark ? UIColor(red: 0.17, green: 0.17, blue: 0.19, alpha: 1) : .white }
    private let brand = EzyLook.primary

    // MARK: Life cycle

    override func loadView() {
        let input = KeyboardInputView(frame: .zero, inputViewStyle: .keyboard)
        input.allowsSelfSizing = true
        view = input
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        let container = view!
        // Two thumbs overlap when typing fast: without this, the second key's touch is dropped.
        container.isMultipleTouchEnabled = true
        keysStack.isMultipleTouchEnabled = true

        strip.showsHorizontalScrollIndicator = false
        strip.translatesAutoresizingMaskIntoConstraints = false
        stripStack.axis = .horizontal
        stripStack.spacing = 6
        stripStack.alignment = .center
        stripStack.translatesAutoresizingMaskIntoConstraints = false
        strip.addSubview(stripStack)

        keysStack.axis = .vertical
        keysStack.spacing = 10
        keysStack.distribution = .fillEqually
        keysStack.translatesAutoresizingMaskIntoConstraints = false
        keysStack.onKeyDown = { [weak self] key in self?.keyDown(key) }
        keysStack.onKeyUp = { [weak self] key in self?.keyUp(key) }
        keysStack.onKeyCancel = { [weak self] key in self?.keyCancel(key) }
        keysStack.onSpaceTrackpadMove = { [weak self] delta in
            guard let self, self.editingKey == nil, self.instantCard?.editingField == nil else { return }
            self.textDocumentProxy.adjustTextPosition(byCharacterOffset: delta)
            Self.tapHaptic()
        }

        cardView.translatesAutoresizingMaskIntoConstraints = false
        cardView.isHidden = true
        panel.translatesAutoresizingMaskIntoConstraints = false
        panel.isHidden = true

        container.addSubview(strip)
        container.addSubview(panel)
        container.addSubview(keysStack)
        container.addSubview(cardView)

        NSLayoutConstraint.activate([
            strip.topAnchor.constraint(equalTo: container.topAnchor, constant: 4),
            strip.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 4),
            strip.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -4),
            strip.heightAnchor.constraint(equalToConstant: 40),

            stripStack.topAnchor.constraint(equalTo: strip.contentLayoutGuide.topAnchor),
            stripStack.bottomAnchor.constraint(equalTo: strip.contentLayoutGuide.bottomAnchor),
            stripStack.leadingAnchor.constraint(equalTo: strip.contentLayoutGuide.leadingAnchor, constant: 2),
            stripStack.trailingAnchor.constraint(equalTo: strip.contentLayoutGuide.trailingAnchor, constant: -2),
            stripStack.heightAnchor.constraint(equalTo: strip.frameLayoutGuide.heightAnchor),

            panel.topAnchor.constraint(equalTo: strip.bottomAnchor, constant: 2),
            panel.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 6),
            panel.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -6),

            keysStack.topAnchor.constraint(equalTo: panel.bottomAnchor, constant: 4),
            keysStack.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 3),
            keysStack.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -3),
            keysStack.bottomAnchor.constraint(equalTo: container.bottomAnchor, constant: -4),

            // The card has its own header, so it covers the strip too.
            cardView.topAnchor.constraint(equalTo: container.topAnchor, constant: 8),
            cardView.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 6),
            cardView.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -6),
            cardView.bottomAnchor.constraint(equalTo: container.bottomAnchor, constant: -4),
        ])
        let h = container.heightAnchor.constraint(equalToConstant: 270)
        h.priority = UILayoutPriority(999)
        h.isActive = true
        heightConstraint = h
        let ph = panel.heightAnchor.constraint(equalToConstant: 0)
        ph.isActive = true
        panelHeight = ph

        buildKeys()
        refreshStrip()
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        EzyShared.reload() // the app or Siri may have saved something new
        resumePendingPhotoPick()
        updateAutoShift()
        buildKeys(force: true)
        refreshStrip(force: true)
        if hasFullAccess, EzyShared.isConnected {
            Task { [weak self] in
                if await EzyAPI.refreshBalance() != nil { await MainActor.run { self?.refreshStrip(force: true) } }
            }
        }
        if hasFullAccess, EzyShared.isConnected, EzyShared.shortcutsAge > 300 {
            Task { [weak self] in
                _ = try? await EzyAPI.refreshShortcuts()
                await MainActor.run { self?.refreshStrip() }
            }
        }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        if presentedViewController == nil && exporting == nil {
            planTask?.cancel()
            resetRewrite()
            lastText = nil
        }
        deleteTimer?.invalidate()
    }

    // Light/Dark switched while the keyboard is up: key and chip colours are set when built, so rebuild.
    override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        guard traitCollection.hasDifferentColorAppearance(comparedTo: previousTraitCollection) else { return }
        buildKeys(force: true)
        refreshStrip(force: true)
    }

    override func textDidChange(_ textInput: UITextInput?) {
        super.textDidChange(textInput)
        if let document = rewriteDraft?.document ?? undo?.expected.document,
           document != textDocumentProxy.documentIdentifier { resetRewrite(); stripSignature = "" }
        if let saved = lastText, saved.document != textDocumentProxy.documentIdentifier { lastText = nil }
        // Undo is offered only while the rewrite and its surroundings are exactly as Replace left them.
        if let edit = undo, edit.expected != currentDraft() { undo = nil; stripSignature = "" }
        // The result was pasted (or the person carried on typing): back to the keys.
        if outcome != nil, (textDocumentProxy.documentContextBeforeInput ?? "") != outcomeContext { outcome = nil }
        if card != nil && editingKey == nil { cardFollowsText() }
        else if card != nil, let key = editingKey { takeDictation(into: key) }
        else if instantCard != nil, let field = instantCard?.editingField { takeInstantDictation(into: field) }
        updateAutoShift()
        buildKeys()
        refreshStrip()
    }

    // MARK: - Instant card methods

    private func openInstantCard(_ ezyCard: EzyCard) {
        // Close any open app card first.
        if card != nil { closeCard() }
        let defaultTheme = ezyCard.themes.first?.id ?? ""
        var state = instantDrafts[ezyCard.id] ?? InstantCardState(card: ezyCard, theme: defaultTheme, message: ezyCard.defaultMessage)
        state.editingField = nil
        state.submitting = false
        instantCard = state
        pickingInstantPhoto = false
        refreshStrip(force: true)
        fadeInPanel()
        guard state.price == nil else { return }
        let id = ezyCard.id
        let name = ezyCard.name
        Task { [weak self] in
            let price = await EzyAPI.cardPrice(id, name: name)
            guard let self, self.instantCard?.card.id == id, let price else { return }
            self.instantCard?.price = price
            self.refreshStrip(force: true)
        }
    }

    /// Back to the Designs list. The edits stay, so opening the same design again carries on.
    private func leaveInstantCard(closeHub close: Bool) {
        if var ic = instantCard {
            ic.editingField = nil
            ic.submitting = false
            instantDrafts[ic.card.id] = ic
        }
        instantCard = nil
        pickingInstantPhoto = false
        if close { closeHub() } else { openHub(.designs) }
    }

    private func editInstantField(_ field: String) {
        guard var ic = instantCard else { return }
        // Delete any /command still in the host text field before capturing the baseline,
        // so the user types into a clean slate (not after "/abhijay" etc.).
        let cmdLen = EzyMatch.command(in: textDocumentProxy.documentContextBeforeInput)?.length ?? 0
        for _ in 0..<cmdLen { textDocumentProxy.deleteBackward() }
        ic.editingField = field
        ic.editBaseline = textDocumentProxy.documentContextBeforeInput ?? ""
        instantCard = ic
        afterTyping()
    }

    private func finishInstantEditing() {
        instantCard?.editingField = nil
        instantCard?.generatedLink = nil  // reset so user re-generates after editing
        setPanel(0)
        afterTyping()
    }

    private func takeInstantDictation(into field: String) {
        guard var ic = instantCard else { return }
        let now = textDocumentProxy.documentContextBeforeInput ?? ""
        guard now.count > ic.editBaseline.count, now.hasPrefix(ic.editBaseline) else { return }
        let added = String(now.dropFirst(ic.editBaseline.count))
        let said = added.trimmingCharacters(in: .whitespacesAndNewlines)
        for _ in 0..<added.count { textDocumentProxy.deleteBackward() }
        guard !said.isEmpty else { return }
        ic.generatedLink = nil // an edit makes the old link stale
        switch field {
        case "sender":    ic.sender    = ic.sender.isEmpty    ? said : ic.sender    + " " + said
        case "recipient": ic.recipient = ic.recipient.isEmpty ? said : ic.recipient + " " + said
        case "message":   ic.message   = ic.message.isEmpty   ? said : ic.message   + " " + said
        default: break
        }
        instantCard = ic
        afterTyping()
    }

    private func instantValue(_ field: String) -> String {
        switch field {
        case "sender":    return instantCard?.sender ?? ""
        case "recipient": return instantCard?.recipient ?? ""
        case "message":   return instantCard?.message ?? ""
        default:          return ""
        }
    }

    private func setInstantValue(_ value: String, for field: String) {
        switch field {
        case "sender":    instantCard?.sender = value
        case "recipient": instantCard?.recipient = value
        case "message":   instantCard?.message = value
        default: return
        }
        instantCard?.generatedLink = nil
    }

    /// Publishing is its own step (charged once); inserting or copying the link comes after, and never sends.
    private func publishInstantCard() {
        guard let ic = instantCard, !ic.submitting, ic.generatedLink == nil else { return }
        instantCard?.submitting = true
        instantCard?.error = nil
        refreshStrip(force: true)
        let productId = ic.card.id
        var content: [String: Any] = [:]
        if !ic.sender.isEmpty { content["sender"] = ic.sender }
        if !ic.recipient.isEmpty { content["recipient"] = ic.recipient }
        if !ic.message.isEmpty { content["message"] = ic.message }
        // Each card family reads its photo from a different field (see src/instant/renderers): a
        // celebration takes its cover from the first item in "memories", a festival and a website
        // site both take it from "cover".
        if let photo = ic.photo {
            if ic.card.category == "celebration" { content["memories"] = [["photo": photo]] }
            else { content["cover"] = photo }
        }
        if ic.card.category != "website" { content["music"] = true }
        let snapshot = (ic.theme, ic.sender, ic.recipient, ic.message, ic.photo)
        Task { [weak self] in
            do {
                let result = try await EzyAPI.publishCard(productId: productId, variantId: snapshot.0, content: content)
                guard let self, self.instantCard?.card.id == productId else { return }
                self.instantCard?.submitting = false
                // Only a link for exactly what is on screen counts.
                if let now = self.instantCard, (now.theme, now.sender, now.recipient, now.message, now.photo) == snapshot {
                    self.instantCard?.generatedLink = result.link
                    self.instantCard?.copied = false
                    UIAccessibility.post(notification: .announcement, argument: "Published. Insert or copy the link.")
                }
                self.refreshStrip(force: true)
            } catch {
                guard let self, self.instantCard?.card.id == productId else { return }
                self.instantCard?.submitting = false
                self.instantCard?.error = self.friendly(error)
                self.refreshStrip(force: true)
            }
        }
    }

    private func insertInstantLink() {
        guard let link = instantCard?.generatedLink else { return }
        if let id = instantCard?.card.id { instantDrafts[id] = nil }
        instantCard = nil
        hubOpen = false
        setPanel(0)
        replaceCommand(with: link)
    }

    private func renderInstantEditor() {
        guard let ic = instantCard, let field = ic.editingField else { return }
        let currentValue: String
        let label: String
        let hint: String
        switch field {
        case "sender":
            currentValue = ic.sender
            label = ic.card.senderLabel.uppercased()
            hint = "Type your name or business name"
        case "recipient":
            currentValue = ic.recipient
            label = "FOR (RECIPIENT'S NAME):"
            hint = "Type the recipient's name"
        case "message":
            currentValue = ic.message
            label = "MESSAGE:"
            hint = "Edit the message"
        default:
            return
        }
        let themeColor = ic.card.themes.first(where: { $0.id == ic.theme })?.color ?? brand

        let caption = EzyLook.label(label, EzyLook.body(11, .bold), dark ? UIColor(white: 0.8, alpha: 1) : EzyLook.muted)
        caption.lineBreakMode = .byTruncatingTail

        let doneBtn = blockButton("Done", fill: EzyLook.selected, text: EzyLook.ink, size: 13, shadow: 0) { [weak self] in self?.finishInstantEditing() }
        let clearBtn = blockButton("Clear", fill: EzyLook.surface, text: EzyLook.ink, size: 13, shadow: 0) { [weak self] in
            guard let self else { return }
            self.setInstantValue("", for: field)
            self.afterTyping()
        }
        clearBtn.alpha = currentValue.isEmpty ? 0.4 : 1
        for b in [doneBtn, clearBtn] { b.widthAnchor.constraint(equalToConstant: 62).isActive = true }
        let top = UIStackView(arrangedSubviews: [caption, doneBtn, clearBtn])
        top.axis = .horizontal
        top.spacing = 8
        top.alignment = .center

        let box = UIView()
        EzyLook.block(box, radius: 14, shadow: 3, fill: EzyLook.surface)
        box.layer.borderColor = themeColor.cgColor
        let shownValue = currentValue.isEmpty ? (hint) : currentValue
        let big = EzyLook.label(shownValue + "▏", EzyLook.body(17, .semibold), currentValue.isEmpty ? EzyLook.muted : EzyLook.ink)
        big.lineBreakMode = .byTruncatingHead
        let hintLabel = EzyLook.label("Type here — your keyboard types into this box", EzyLook.body(12), EzyLook.muted)
        let inner = UIStackView(arrangedSubviews: [big, hintLabel])
        inner.axis = .vertical
        inner.spacing = 0
        inner.translatesAutoresizingMaskIntoConstraints = false
        box.addSubview(inner)

        let stack = UIStackView(arrangedSubviews: [top, box])
        stack.axis = .vertical
        stack.spacing = 6
        stack.translatesAutoresizingMaskIntoConstraints = false
        panel.addSubview(stack)
        NSLayoutConstraint.activate([
            top.heightAnchor.constraint(equalToConstant: 32),
            box.heightAnchor.constraint(equalToConstant: 54),
            inner.leadingAnchor.constraint(equalTo: box.leadingAnchor, constant: 12),
            inner.trailingAnchor.constraint(equalTo: box.trailingAnchor, constant: -12),
            inner.centerYAnchor.constraint(equalTo: box.centerYAnchor),
            stack.topAnchor.constraint(equalTo: panel.topAnchor, constant: 2),
            stack.leadingAnchor.constraint(equalTo: panel.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -4),
        ])
        setPanel(102)
    }

    /// Dictation (iOS's own mic) types into the app's box. While a card box is being edited, move what was said
    /// into that box and take it out of the chat, so each box can be filled by voice one at a time.
    private func takeDictation(into key: String) {
        let now = textDocumentProxy.documentContextBeforeInput ?? ""
        guard now.count > editBaseline.count, now.hasPrefix(editBaseline) else { return }
        let added = String(now.dropFirst(editBaseline.count))
        guard card != nil else { return }
        let said = added.trimmingCharacters(in: .whitespacesAndNewlines)
        for _ in 0..<added.count { textDocumentProxy.deleteBackward() }
        guard !said.isEmpty else { return }
        let current = card!.values[key] ?? ""
        card!.values[key] = current.isEmpty ? said : current + " " + said
        card!.edited.insert(key)
        card!.fromProfile.remove(key)
        afterTyping()
    }

    // MARK: - Keys

    private func rows() -> [[String]] {
        switch page {
        case .letters:
            return [
                ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
                ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
                ["⇧", "z", "x", "c", "v", "b", "n", "m", "⌫"],
                ["123", "🌐", "/", "space", "return"],
            ]
        case .numbers:
            return [
                ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
                ["-", "/", ":", ";", "(", ")", "₹", "&", "@", "\""],
                ["#+=", ".", ",", "?", "!", "'", "⌫"],
                ["ABC", "🌐", "\\", "space", "return"],
            ]
        case .symbols:
            return [
                ["[", "]", "{", "}", "#", "%", "^", "*", "+", "="],
                ["_", "\\", "|", "~", "<", ">", "$", "€", "£", "•"],
                ["123", ".", ",", "?", "!", "'", "⌫"],
                ["ABC", "🌐", "/", "space", "return"],
            ]
        }
    }

    private func buildKeys(force: Bool = false) {
        guard isViewLoaded else { return }
        let signature = "\(page)|\(returnTitle())|\(dark)|\(needsInputModeSwitchKey)"
        if !force && signature == keysSignature {
            // Only shift changed: retitle the keys that are already there (no views are rebuilt).
            if shift != facesShift { refreshKeyFaces() }
            return
        }
        keysSignature = signature
        facesShift = shift
        facesPage = page
        keysStack.arrangedSubviews.forEach { $0.removeFromSuperview() }
        view.backgroundColor = .clear
        for (index, row) in rows().enumerated() {
            let rowStack = UIStackView()
            rowStack.isMultipleTouchEnabled = true
            rowStack.axis = .horizontal
            rowStack.spacing = 6
            rowStack.distribution = .fill
            var letterKeys: [UIView] = []
            let bottom = index == 3
            for title in row {
                if title == "🌐" && !needsInputModeSwitchKey { continue }
                let key = makeKey(title, bottomRow: bottom)
                rowStack.addArrangedSubview(key)
                if isCharacterKey(title, bottomRow: bottom) { letterKeys.append(key) }
            }
            let middle = index == 1 && page == .letters
            // Character keys share one width; the rest take what is left (like Apple's layout).
            // In the middle letter row, "a" and "l" stretch to the edges instead.
            let equal = middle ? Array(letterKeys.dropFirst().dropLast()) : letterKeys
            if let first = equal.first {
                for other in equal.dropFirst() {
                    other.widthAnchor.constraint(equalTo: first.widthAnchor).isActive = true
                }
            }
            keysStack.addArrangedSubview(rowStack)
            if middle, let a = letterKeys.first, let l = letterKeys.last, let inner = equal.first {
                // The same width as a top-row key: ten of them with nine 6pt gaps.
                inner.widthAnchor.constraint(equalTo: rowStack.widthAnchor, multiplier: 0.1, constant: -5.4).isActive = true
                a.widthAnchor.constraint(equalTo: l.widthAnchor).isActive = true
            }
            // Function keys in rows 3 and 4 get fixed proportions.
            for case let key as KeyButton in rowStack.arrangedSubviews {
                switch key.keyValue {
                case "⇧", "⌫", "#+=":
                    if let first = letterKeys.first { key.widthAnchor.constraint(equalTo: first.widthAnchor, multiplier: page == .letters ? 1.35 : 1.6).isActive = true }
                case "123", "ABC", "🌐":
                    key.widthAnchor.constraint(equalToConstant: 42).isActive = true
                case "/" where bottom, "\\" where bottom:
                    key.widthAnchor.constraint(equalToConstant: 42).isActive = true
                case "return":
                    key.widthAnchor.constraint(equalToConstant: 88).isActive = true
                default: break
                }
            }
        }
    }

    /// Changes capitals and the shift arrow on the existing keys, the way Apple's keyboard does.
    private func refreshKeyFaces() {
        facesShift = shift
        func visit(_ view: UIView) {
            if let key = view as? KeyButton {
                switch key.keyValue {
                case "⇧":
                    let name = shift == .locked ? "capslock.fill" : (shift == .once ? "shift.fill" : "shift")
                    key.setImage(UIImage(systemName: name), for: .normal)
                    key.baseColor = shift != .off ? letterKeyColor : functionKeyColor
                    key.backgroundColor = key.baseColor
                case "⌫", "123", "ABC", "#+=", "🌐", "space", "return", "/", "\\": break
                default:
                    if page == .letters {
                        let shown = shift != .off ? key.keyValue.uppercased() : key.keyValue
                        if key.title(for: .normal) != shown { key.setTitle(shown, for: .normal) }
                    }
                }
                return
            }
            view.subviews.forEach(visit)
        }
        visit(keysStack)
    }

    private func isCharacterKey(_ title: String, bottomRow: Bool) -> Bool {
        !bottomRow && !["⇧", "⌫", "123", "ABC", "#+=", "🌐", "space", "return"].contains(title)
    }

    private func makeKey(_ title: String, bottomRow: Bool) -> KeyButton {
        let key = KeyButton(type: .custom)
        // Each key must opt in on its own -- the container allowing multi-touch isn't enough.
        // Without this, a second finger landing on another key while the first is still down
        // gets silently dropped, which is exactly what two-handed/fast typing does.
        key.isMultipleTouchEnabled = true
        key.isUserInteractionEnabled = (title == "🌐")
        key.keyValue = title
        key.layer.cornerRadius = 6
        key.layer.shadowColor = UIColor.black.cgColor
        key.layer.shadowOpacity = dark ? 0.25 : 0.18
        key.layer.shadowOffset = CGSize(width: 0, height: 1)
        key.layer.shadowRadius = 0
        key.setTitleColor(keyTextColor, for: .normal)
        let isFunction = !isCharacterKey(title, bottomRow: bottomRow) && title != "space"
        key.baseColor = isFunction ? functionKeyColor : letterKeyColor
        key.pressedColor = isFunction ? functionPressedColor : letterPressedColor
        key.backgroundColor = key.baseColor
        key.titleLabel?.font = .systemFont(ofSize: isFunction ? 15.5 : 22.5, weight: isFunction ? .medium : .regular)

        switch title {
        case "⇧":
            let name = shift == .locked ? "capslock.fill" : (shift == .once ? "shift.fill" : "shift")
            key.setImage(UIImage(systemName: name), for: .normal)
            if shift != .off { key.baseColor = letterKeyColor; key.backgroundColor = letterKeyColor }
        case "⌫":
            key.setImage(UIImage(systemName: "delete.left"), for: .normal)
        case "🌐":
            key.setImage(UIImage(systemName: "globe"), for: .normal)
            key.addTarget(self, action: #selector(handleInputModeList(from:with:)), for: .allTouchEvents)
        case "space":
            key.setTitle("space", for: .normal)
            key.titleLabel?.font = .systemFont(ofSize: 16)
        case "return":
            key.setTitle(returnTitle(), for: .normal)
            key.titleLabel?.font = .systemFont(ofSize: 16)
        case "/" where bottomRow, "\\" where bottomRow:
            // The Ezyourlife key: starts a shortcut or app command.
            key.setTitle(title, for: .normal)
            key.setTitleColor(.white, for: .normal)
            key.baseColor = brand
            key.pressedColor = brand.withAlphaComponent(0.7)
            key.backgroundColor = brand
            key.titleLabel?.font = .boldSystemFont(ofSize: 20)
        default:
            let shown = (page == .letters && shift != .off) ? title.uppercased() : title
            key.setTitle(shown, for: .normal)
        }
        key.tintColor = keyTextColor
        return key
    }

    private func returnTitle() -> String {
        if editingKey != nil { return currentFieldIsList ? "new line" : "done" }
        if let field = instantCard?.editingField { return field == "message" ? "new line" : "done" }
        switch textDocumentProxy.returnKeyType ?? .default {
        case .go: return "go"
        case .search, .google, .yahoo: return "search"
        case .send: return "send"
        case .done: return "done"
        case .next: return "next"
        case .join: return "join"
        default: return "return"
        }
    }

    // MARK: Key actions

    /// A real tap of the Taptic Engine on every key press, matching system-keyboard "feel".
    /// `UIImpactFeedbackGenerator` does nothing in a keyboard extension (Apple blocks the Haptic
    /// Engine there) — this plays Apple's own "Actuate" system sound instead, which is the one
    /// documented way an app extension can still reach the Taptic Engine.
    private static func tapHaptic() {
        AudioServicesPlaySystemSoundWithCompletion(1519, nil)
    }

    @objc private func keyDown(_ key: KeyButton) {
        key.backgroundColor = key.pressedColor
        UIDevice.current.playInputClick()
        Self.tapHaptic()
        showCallout(for: key)
        // Function & brand keys get a subtle micro-press; letter keys stay crisp and stationary
        // like iOS / Raycast so fast two-thumb typing never feels mushy.
        if key.keyValue.count > 1 || ["/", "\\", "⇧", "⌫"].contains(key.keyValue) {
            UIView.animate(withDuration: 0.05, delay: 0, options: [.curveEaseOut, .allowUserInteraction, .beginFromCurrentState], animations: {
                key.transform = CGAffineTransform(scaleX: 0.95, y: 0.95)
            })
        }
        if key.keyValue == "⌫" {
            deleteBackward()
            deleteRepeats = 0
            deleteTimer?.invalidate()
            deleteTimer = Timer.scheduledTimer(withTimeInterval: 0.42, repeats: false) { [weak self] _ in
                self?.deleteTimer = Timer.scheduledTimer(withTimeInterval: 0.075, repeats: true) { [weak self] _ in
                    guard let self else { return }
                    self.deleteRepeats += 1
                    // After a while, delete whole words, like Apple's keyboard.
                    if self.deleteRepeats > 14 { self.deleteWord() } else { self.deleteBackward() }
                }
            }
        }
    }

    @objc private func keyCancel(_ key: KeyButton) {
        key.backgroundColor = key.baseColor
        hideCallout(immediately: true)
        if key.keyValue == "⌫" { deleteTimer?.invalidate() }
        if key.transform != .identity {
            UIView.animate(withDuration: 0.09, delay: 0, options: [.curveEaseOut, .allowUserInteraction, .beginFromCurrentState], animations: {
                key.transform = .identity
            })
        }
    }

    @objc private func keyUp(_ key: KeyButton) {
        key.backgroundColor = key.baseColor
        hideCallout(immediately: false)
        if key.keyValue == "⌫" { deleteTimer?.invalidate() }
        if key.transform != .identity {
            UIView.animate(withDuration: 0.1, delay: 0, usingSpringWithDamping: 0.85, initialSpringVelocity: 0.4, options: [.allowUserInteraction, .beginFromCurrentState], animations: {
                key.transform = .identity
            })
        }
        switch key.keyValue {
        case "⌫":
            break
        case "⇧":
            let now = Date()
            if now.timeIntervalSince(lastShiftTap) < 0.35 { shift = .locked } else { shift = (shift == .off) ? .once : .off }
            lastShiftTap = now
            buildKeys()
        case "123":
            page = .numbers; buildKeys()
        case "#+=":
            page = .symbols; buildKeys()
        case "ABC":
            page = .letters; buildKeys()
        case "space":
            let now = Date()
            let before = contextBefore
            if now.timeIntervalSince(lastSpaceTap) < 0.4, before.hasSuffix(" "), let c = before.dropLast().last, c.isLetter || c.isNumber {
                removeOne()
                type(". ")
            } else {
                type(" ")
                if page != .letters { page = .letters }
            }
            lastSpaceTap = now
            afterTyping()
        case "return":
            if editingKey != nil && !currentFieldIsList {
                finishEditing()
            } else if let field = instantCard?.editingField, field != "message" {
                finishInstantEditing()
            } else {
                type("\n")
                afterTyping()
            }
        default:
            var text = key.keyValue
            if page == .letters && shift != .off { text = text.uppercased() }
            type(text)
            if page == .letters && shift == .once { shift = .off }
            if page != .letters && (text == "'" ) { page = .letters }
            afterTyping()
        }
    }

    // One reused label for the whole keyboard's life: allocating and inserting a fresh UIView into
    // the hierarchy on every keystroke (then removing it again) is real per-keystroke work that
    // fast typing feels, especially stacked with everything else a keystroke already triggers.
    private lazy var callout: UILabel = {
        let pop = UILabel()
        pop.textAlignment = .center
        pop.font = .systemFont(ofSize: 34, weight: .regular)
        pop.layer.cornerRadius = 10
        pop.layer.borderWidth = 0.5
        pop.layer.shadowColor = UIColor.black.cgColor
        pop.layer.shadowOffset = CGSize(width: 0, height: 3)
        pop.layer.shadowRadius = 6
        pop.isUserInteractionEnabled = false
        pop.isHidden = true
        view.addSubview(pop)
        return pop
    }()

    /// The enlarged letter above the pressed key, like Apple's & Raycast's keyboard.
    private func showCallout(for key: KeyButton) {
        guard let text = key.title(for: .normal), text.count == 1, key.keyValue.count == 1,
              !["/", "\\"].contains(key.keyValue) || page != .letters else { hideCallout(immediately: true); return }
        calloutHideWorkItem?.cancel()
        calloutHideWorkItem = nil
        let frame = key.convert(key.bounds, to: view)
        let width = frame.width + 18
        callout.layer.removeAllAnimations()
        callout.transform = .identity
        callout.frame = CGRect(x: min(max(frame.midX - width / 2, 2), view.bounds.width - width - 2),
                               y: max(frame.minY - 52, 0), width: width, height: 56)
        callout.text = text
        callout.textColor = keyTextColor
        callout.backgroundColor = dark ? UIColor(red: 0.28, green: 0.28, blue: 0.31, alpha: 1) : .white
        callout.layer.borderColor = (dark ? UIColor.white.withAlphaComponent(0.14) : UIColor.black.withAlphaComponent(0.10)).cgColor
        callout.layer.shadowOpacity = dark ? 0.45 : 0.18
        callout.layer.shadowPath = UIBezierPath(roundedRect: callout.bounds, cornerRadius: 10).cgPath
        callout.alpha = 1
        callout.isHidden = false
        callout.transform = CGAffineTransform(scaleX: 0.9, y: 0.9).translatedBy(x: 0, y: 4)
        view.bringSubviewToFront(callout)
        UIView.animate(withDuration: 0.05, delay: 0, options: [.curveEaseOut, .allowUserInteraction, .beginFromCurrentState], animations: {
            self.callout.transform = .identity
        })
    }

    private func hideCallout(immediately: Bool) {
        calloutHideWorkItem?.cancel()
        calloutHideWorkItem = nil
        if immediately {
            callout.layer.removeAllAnimations()
            callout.isHidden = true
            return
        }
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            UIView.animate(withDuration: 0.06, delay: 0, options: [.curveEaseOut, .allowUserInteraction], animations: {
                self.callout.alpha = 0
                self.callout.transform = CGAffineTransform(scaleX: 0.94, y: 0.94)
            }, completion: { finished in
                if finished && self.callout.alpha == 0 {
                    self.callout.isHidden = true
                    self.callout.alpha = 1
                    self.callout.transform = .identity
                }
            })
        }
        calloutHideWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.045, execute: work)
    }

    /// Where typing goes: into the box being edited on the details card, otherwise into the app's text box.
    private func type(_ text: String) {
        if let key = editingKey, card != nil {
            card!.values[key, default: ""] += text
            card!.edited.insert(key)
            card!.fromProfile.remove(key)
        } else if let field = instantCard?.editingField {
            setInstantValue(instantValue(field) + text, for: field)
        } else {
            textDocumentProxy.insertText(text)
        }
    }

    private func removeOne() {
        if let key = editingKey, card != nil {
            var value = card!.values[key] ?? ""
            if !value.isEmpty { value.removeLast() }
            card!.values[key] = value
            card!.edited.insert(key)
            card!.fromProfile.remove(key)
        } else if let field = instantCard?.editingField {
            setInstantValue(String(instantValue(field).dropLast()), for: field)
        } else {
            textDocumentProxy.deleteBackward()
        }
    }

    private var contextBefore: String {
        if let key = editingKey, let card { return card.values[key] ?? "" }
        if let field = instantCard?.editingField { return instantValue(field) }
        return textDocumentProxy.documentContextBeforeInput ?? ""
    }

    private func deleteBackward() {
        removeOne()
        afterTyping()
    }

    private func deleteWord() {
        let before = contextBefore
        var count = 0
        for ch in before.reversed() {
            if ch.isWhitespace && count > 0 { break }
            count += 1
        }
        for _ in 0..<max(count, 1) { removeOne() }
        afterTyping()
    }

    private func afterTyping() {
        // Fetched once and threaded through: `contextBefore` can cross into the host app, and
        // asking twice on every keystroke is avoidable work fast typing (two-three fingers at
        // once) can't afford.
        let before = contextBefore
        updateAutoShift(before: before)
        buildKeys()
        refreshStrip(before: before)
    }

    private func updateAutoShift(before: String? = nil) {
        guard shift != .locked, page == .letters else { return }
        let type = editingKey != nil || instantCard?.editingField != nil ? UITextAutocapitalizationType.sentences : (textDocumentProxy.autocapitalizationType ?? .sentences)
        if type == UITextAutocapitalizationType.none { shift = .off; return }
        if type == .allCharacters { shift = .once; return }
        let before = before ?? contextBefore
        let trimmed = before.trimmingCharacters(in: .whitespaces)
        if before.isEmpty || before.hasSuffix("\n") {
            shift = .once
        } else if type == .words && before.hasSuffix(" ") {
            shift = .once
        } else if before.hasSuffix(" "), let last = trimmed.last, ".?!".contains(last) {
            shift = .once
        } else {
            shift = .off
        }
    }

    // MARK: - The strip

    private func refreshStrip(force: Bool = false, before: String? = nil) {
        guard isViewLoaded else { return }
        applyMode()
        // Typing ordinary text changes nothing in the strip: skip the redraw.
        let command = card == nil ? EzyMatch.command(in: before ?? contextBefore)?.text : nil
        let editingValue = editingKey.flatMap { card?.values[$0] } ?? ""
        var parts: [String] = []
        parts.append(busy ?? "")
        parts.append(dark ? "dark" : "light")
        parts.append(notice ?? "")
        parts.append(hasFullAccess ? "fa" : "")
        parts.append(EzyShared.isConnected ? "on" : "")
        parts.append(command ?? "∅")
        parts.append("\(hubOpen)\(hubDismissed)\(pickerTab.rawValue)\(searchFailed)\(rewriteID != nil)\(undo != nil)\(webOnlyApp?.id ?? "")\(webOnlyCopied)\(rephraseWarning ?? "")")
        parts.append(rephraseDraft().isEmpty ? "" : "draft")
        parts.append(lastText == nil ? "" : "save")
        parts.append(appResults.map { $0.id }.joined(separator: ","))
        parts.append(suggestion?.text ?? "")
        if let card { parts.append(card.app.id + "|" + String(card.values.count)) }
        parts.append(outcome?.headline ?? "")
        parts.append(String(EzyShared.balance ?? -1))
        parts.append(editingKey ?? "")
        parts.append(editingValue)
        parts.append((EzyShared.lastResult?.isFresh ?? false) ? "last" : "")
        if let ic = instantCard {
            let fields: [String] = [ic.card.id, ic.theme, ic.sender, ic.recipient, ic.message, ic.editingField ?? "",
                                    ic.generatedLink ?? "", ic.submitting ? "1" : "0", String(ic.price ?? -1), ic.error ?? "", ic.copied ? "c" : ""]
            parts.append(fields.joined(separator: "|"))
        }
        let signature = parts.joined(separator: "¦")
        draftLabel?.text = rephraseDraft() // cheap: keeps the preview current without a redraw
        if !force && signature == stripSignature { return }
        stripSignature = signature
        // No animation here: this runs on every keystroke, and a transition snapshot on each one
        // made typing feel laggy. The strip's content just updates; applyMode's crossfade (keys <->
        // card, and the AI result arriving) is the one that's rare enough to animate.
        rebuildStripContent()
    }

    private func rebuildStripContent() {
        stripStack.arrangedSubviews.forEach { $0.removeFromSuperview() }
        // Swap the panel's content in place; close it only if nothing below puts something in it.
        panel.subviews.forEach { $0.removeFromSuperview() }
        defer { if panel.subviews.isEmpty { setPanel(0) } }

        if let busy {
            addChip(busy, style: .note)
            return
        }
        if let notice {
            let isNetworkError = notice.lowercased().contains("internet") || notice.lowercased().contains("network")
            if isNetworkError {
                addChip("No internet · tap to retry", style: .note) { [weak self] in self?.notice = nil; self?.refreshStrip(force: true) }
            } else {
                addChip(notice, style: .note) { [weak self] in self?.notice = nil; self?.refreshStrip() }
            }
            return
        }
        guard hasFullAccess else {
            addChip("Go to Settings › EZYOURLIFE › Keyboards and turn on Allow Full Access", style: .note)
            return
        }
        guard EzyShared.isConnected else {
            addChip("Open the EZYOURLIFE app › Keyboard and voice › Connect", style: .note)
            return
        }

        if let result = lastText, result.document == textDocumentProxy.documentIdentifier,
           card == nil, outcome == nil, instantCard == nil, !hubOpen,
           EzyMatch.command(in: contextBefore) == nil || hubDismissed {
            addChip("Save to Files", style: .primary, icon: "folder") { [weak self] in
                self?.exportText(result.text, name: result.name)
            }
            addChip("Copy", style: .plain) { UIPasteboard.general.string = result.text }
            addChip("Done", style: .plain) { [weak self] in
                self?.lastText = nil
                self?.refreshStrip(force: true)
            }
            return
        }

        // The details card is open.
        if let card {
            if let key = editingKey, card.fields.contains(where: { $0.key == key }) {
                addHeader(card.app.name)
                addChip("Done", style: .primary) { [weak self] in self?.finishEditing() }
                renderEditor(card, key: key)
            } else {
                addHeader(card.app.name)
                addChip("Tap a box to change it, or say more after the command", style: .note)
            }
            return
        }
        if outcome != nil {
            addHeader("Done")
            return
        }

        // Instant card customisation form.
        if let ic = instantCard {
            renderInstantCardStrip(ic)
            if pickingInstantPhoto { renderInstantPhotoPicker() }
            else if ic.editingField != nil { renderInstantEditor() }
            else { renderInstantForm(ic) }
            return
        }

        let command = EzyMatch.command(in: textDocumentProxy.documentContextBeforeInput)
        if command == nil {
            lastWordCount = 0
            suggestion = nil
            hubDismissed = false
        }
        guard hubOpen || (command != nil && !hubDismissed) else {
            renderIdleStrip()
            return
        }
        renderHubHeader()
        let body = hubBody()
        switch pickerTab {
        case .apps: renderApps(into: body, command: command?.text)
        case .rephrase: renderRephrase(into: body)
        case .designs: renderDesigns(into: body)
        }
        setPanel(Self.hubHeight)
    }

    // MARK: The hub (Apps, Rephrase, Designs) above the keys

    private static let hubHeight: CGFloat = 204

    private func openHub(_ tab: PickerTab) {
        let switching = hubOpen && tab != pickerTab
        hubOpen = true
        hubDismissed = false
        pickerTab = tab
        webOnlyApp = nil
        webOnlyCopied = false
        planTask?.cancel()
        plannedText = ""
        resetRewrite()
        refreshStrip(force: true)
        if switching { fadeInPanel() }
    }

    /// Tabs swap their content with a short fade and lift; the keys below never move.
    private func fadeInPanel() {
        guard !UIAccessibility.isReduceMotionEnabled, !panel.isHidden else { return }
        for body in panel.subviews {
            body.alpha = 0
            body.transform = CGAffineTransform(translationX: 0, y: 8)
            UIView.animate(withDuration: 0.2, delay: 0, usingSpringWithDamping: 0.88, initialSpringVelocity: 0,
                           options: [.allowUserInteraction, .beginFromCurrentState],
                           animations: { body.alpha = 1; body.transform = .identity })
        }
    }

    private func closeHub() {
        hubOpen = false
        hubDismissed = true
        webOnlyApp = nil
        planTask?.cancel()
        plannedText = ""
        pickerTab = .apps
        resetRewrite()
        refreshStrip(force: true)
    }

    private func renderIdleStrip() {
        if let last = EzyShared.lastResult, last.isFresh {
            addChip("Insert: \(last.title)", style: .primary) { [weak self] in self?.insertLastResult(last) }
        }
        stripStack.addArrangedSubview(sparkButton { [weak self] in self?.openHub(.apps) })
        addChip("Type / for AI", style: .plain) { [weak self] in self?.openHub(.apps) }
        addChip("Rephrase", style: .plain) { [weak self] in self?.openHub(.rephrase) }
        addChip("Designs", style: .plain) { [weak self] in self?.openHub(.designs) }
        addChip("", style: .plain, icon: "mic.fill") { [weak self] in
            // One tap: start the command, then the person taps iOS's own mic and speaks.
            self?.textDocumentProxy.insertText("/")
            self?.afterTyping()
        }
    }

    private func sparkButton(_ action: @escaping () -> Void) -> ChipButton {
        let b = ChipButton(type: .system)
        b.setImage(UIImage(systemName: "sparkle", withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .bold)), for: .normal)
        b.tintColor = EzyLook.tint
        b.backgroundColor = EzyLook.raised
        b.layer.cornerRadius = 9
        b.accessibilityLabel = "Ezyourlife"
        b.widthAnchor.constraint(equalToConstant: 30).isActive = true
        b.heightAnchor.constraint(equalToConstant: 30).isActive = true
        b.handler = action
        b.addTarget(b, action: #selector(ChipButton.tapped), for: .touchUpInside)
        return b
    }

    private func renderHubHeader() {
        stripStack.addArrangedSubview(sparkButton { [weak self] in self?.openHub(.apps) })
        let tabs = UIStackView()
        tabs.axis = .horizontal
        tabs.spacing = 2
        tabs.isLayoutMarginsRelativeArrangement = true
        tabs.layoutMargins = UIEdgeInsets(top: 2, left: 2, bottom: 2, right: 2)
        tabs.backgroundColor = EzyLook.raised
        tabs.layer.cornerRadius = 10
        for tab in PickerTab.allCases {
            let on = tab == pickerTab
            let b = ChipButton(type: .system)
            b.setTitle(tab.rawValue, for: .normal)
            b.titleLabel?.font = .systemFont(ofSize: 13, weight: on ? .bold : .medium)
            b.setTitleColor(on ? .white : EzyLook.muted, for: .normal)
            b.backgroundColor = on ? EzyLook.primary : .clear
            b.layer.cornerRadius = 8
            b.contentEdgeInsets = UIEdgeInsets(top: 5, left: 10, bottom: 5, right: 10)
            b.accessibilityTraits = on ? [.button, .selected] : .button
            b.handler = { [weak self] in
                guard self?.pickerTab != tab else { return }
                self?.openHub(tab)
            }
            b.addTarget(b, action: #selector(ChipButton.tapped), for: .touchUpInside)
            tabs.addArrangedSubview(b)
        }
        stripStack.addArrangedSubview(tabs)
        stripStack.addArrangedSubview(closeButton { [weak self] in self?.closeHub() })
    }

    /// A round close control, 44 pt to touch, labelled for VoiceOver.
    private func closeButton(_ action: @escaping () -> Void) -> ChipButton {
        let b = ChipButton(type: .system)
        b.setImage(UIImage(systemName: "xmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .bold)), for: .normal)
        b.tintColor = EzyLook.ink
        b.backgroundColor = EzyLook.raised
        b.layer.cornerRadius = 16
        b.layer.borderWidth = 0.5
        b.layer.borderColor = EzyLook.border.cgColor
        b.accessibilityLabel = "Close"
        b.widthAnchor.constraint(equalToConstant: 32).isActive = true
        b.heightAnchor.constraint(equalToConstant: 32).isActive = true
        b.handler = action
        b.addTarget(b, action: #selector(ChipButton.tapped), for: .touchUpInside)
        return b
    }

    /// The panel's scrolling column; the panel keeps one height, so the keys never move between tabs.
    private func hubBody() -> UIStackView {
        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        let list = UIStackView()
        list.axis = .vertical
        list.spacing = 6
        list.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(list)
        panel.addSubview(scroll)
        NSLayoutConstraint.activate([
            scroll.topAnchor.constraint(equalTo: panel.topAnchor, constant: 2),
            scroll.bottomAnchor.constraint(equalTo: panel.bottomAnchor),
            scroll.leadingAnchor.constraint(equalTo: panel.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: panel.trailingAnchor),
            list.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            list.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -4),
            list.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            list.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            list.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor),
        ])
        return list
    }

    private func note(_ text: String) -> UILabel {
        EzyLook.label(text, EzyLook.body(13), dark ? UIColor(white: 0.8, alpha: 1) : EzyLook.muted, lines: 0)
    }

    private func caption(_ text: String) -> UILabel {
        EzyLook.label(text, EzyLook.body(11, .bold), dark ? UIColor(white: 0.7, alpha: 1) : EzyLook.muted)
    }

    private func pill(_ title: String, primary: Bool = false, _ action: @escaping () -> Void) -> ChipButton {
        let b = ChipButton(type: .system)
        b.setTitle(title, for: .normal)
        b.titleLabel?.font = EzyLook.body(13, .semibold)
        b.setTitleColor(primary ? .white : EzyLook.ink, for: .normal)
        b.backgroundColor = primary ? EzyLook.primary : EzyLook.raised
        b.layer.cornerRadius = 10
        b.layer.borderWidth = 0.5
        b.layer.borderColor = EzyLook.border.cgColor
        b.contentEdgeInsets = UIEdgeInsets(top: 6, left: 12, bottom: 6, right: 12)
        b.titleLabel?.adjustsFontSizeToFitWidth = true
        b.titleLabel?.minimumScaleFactor = 0.85
        b.heightAnchor.constraint(equalToConstant: 40).isActive = true
        b.handler = action
        b.addTarget(b, action: #selector(ChipButton.tapped), for: .touchUpInside)
        return b
    }

    /// A row of buttons that scrolls sideways when it is wider than the keyboard.
    private func strip(of views: [UIView]) -> UIScrollView {
        let scroll = UIScrollView()
        scroll.showsHorizontalScrollIndicator = false
        let row = UIStackView(arrangedSubviews: views)
        row.axis = .horizontal
        row.spacing = 6
        row.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(row)
        NSLayoutConstraint.activate([
            row.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            row.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor),
            row.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            row.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            row.heightAnchor.constraint(equalTo: scroll.frameLayoutGuide.heightAnchor),
            scroll.heightAnchor.constraint(equalToConstant: 40),
        ])
        return scroll
    }

    /// A white tappable row: icon, name, one line of detail and the price.
    private func itemRow(symbol: String, color: UIColor, name: String, detail: String, price: String, best: Bool = false, _ action: @escaping () -> Void) -> ChipButton {
        let row = ChipButton(type: .custom)
        row.backgroundColor = EzyLook.surface
        row.layer.cornerRadius = 12
        row.layer.borderWidth = best ? 1.5 : 0.5
        row.layer.borderColor = (best ? EzyLook.tint : EzyLook.border).cgColor
        let icon = UIImageView(image: UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)))
        icon.tintColor = EzyLook.ink
        icon.contentMode = .center
        icon.backgroundColor = color.withAlphaComponent(0.75)
        icon.layer.cornerRadius = 8
        icon.clipsToBounds = true
        icon.widthAnchor.constraint(equalToConstant: 30).isActive = true
        icon.heightAnchor.constraint(equalToConstant: 30).isActive = true
        var texts: [UIView] = [EzyLook.label(name, EzyLook.body(14, .bold), EzyLook.ink)]
        if !detail.isEmpty { texts.append(EzyLook.label(detail, EzyLook.body(11), EzyLook.muted)) }
        let column = UIStackView(arrangedSubviews: texts)
        column.axis = .vertical
        let cost = EzyLook.label(price, EzyLook.body(12, .bold), EzyLook.muted)
        cost.setContentHuggingPriority(.required, for: .horizontal)
        cost.setContentCompressionResistancePriority(.required, for: .horizontal)
        let line = UIStackView(arrangedSubviews: [icon, column, cost])
        line.spacing = 8
        line.alignment = .center
        line.isUserInteractionEnabled = false
        line.translatesAutoresizingMaskIntoConstraints = false
        row.addSubview(line)
        NSLayoutConstraint.activate([
            line.leadingAnchor.constraint(equalTo: row.leadingAnchor, constant: 8),
            line.trailingAnchor.constraint(equalTo: row.trailingAnchor, constant: -10),
            line.centerYAnchor.constraint(equalTo: row.centerYAnchor),
            row.heightAnchor.constraint(equalToConstant: 44),
        ])
        row.accessibilityLabel = [name, detail, price].filter { !$0.isEmpty }.joined(separator: ", ")
        row.handler = action
        row.addTarget(row, action: #selector(ChipButton.tapped), for: .touchUpInside)
        return row
    }

    // MARK: Apps

    private func renderApps(into list: UIStackView, command: String?) {
        if let app = webOnlyApp {
            renderWebOnly(app, into: list)
            return
        }
        let text = command ?? ""
        let words = text.split(separator: " ", omittingEmptySubsequences: true)
        let first = words.first.map(String.init) ?? ""
        let details = words.dropFirst().joined(separator: " ")
        let query = first.lowercased() == "pm" ? "promptmaster" : first
        if lastQuery != query { searchFailed = false }
        // Several words arriving at once means dictation (or a paste): open the card by itself when it's ready.
        let jumped = words.count - lastWordCount >= 2
        lastWordCount = words.count

        // The search box is the "/" command in the person's own message box; tapping here starts one.
        let search = pill(command == nil ? "🔍  Type / to search apps, or describe a task" : "🔍  /\(text)") { [weak self] in
            guard command == nil else { return }
            self?.textDocumentProxy.insertText("/")
            self?.afterTyping()
        }
        search.contentHorizontalAlignment = .leading
        search.titleLabel?.lineBreakMode = .byTruncatingHead
        list.addArrangedSubview(search)

        if first.isEmpty {
            let recent = EzyShared.recentApps
            if !recent.isEmpty {
                list.addArrangedSubview(caption("RECENT APPS"))
                list.addArrangedSubview(strip(of: recent.map { app in
                    pill(app.name) { [weak self] in self?.pickAction(.app(app, nil), details: "", command: text) }
                }))
            } else {
                list.addArrangedSubview(note("Apps you run show up here."))
            }
            if command == nil, !rephraseDraft().isEmpty {
                list.addArrangedSubview(itemRow(symbol: "wand.and.stars", color: EzyLook.selected, name: "Draft detected in composer",
                                                detail: "Tap Rephrase above to refine tone instantly.", price: "") { [weak self] in self?.openHub(.rephrase) })
            }
            return
        }

        var items: [PickItem] = []
        // The person's own exact shortcut always comes first, ahead of any generic or predicted match.
        let shortcutHits = EzyMatch.shortcuts(EzyShared.shortcuts, for: first)
        let exact = shortcutHits.filter { $0.key.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "/\\")) == first.lowercased() }
        items += exact.map { PickItem.shortcut($0) }
        if let suggestion, suggestion.text == text, let app = suggestion.plan.app { items.append(.app(app, suggestion.plan)) }
        if let suggestion, suggestion.text == text {
            items += (suggestion.plan.alternatives ?? []).map { PickItem.app($0, nil) }
        }
        let shown = Set(items.compactMap { item -> String? in if case .app(let a, _) = item { return a.id } else { return nil } })
        items += EzyMatch.rank(lastQuery == query ? appResults : [], for: query).prefix(8).filter { !shown.contains($0.id) }.map { PickItem.app($0, nil) }
        items += shortcutHits.filter { !exact.contains($0) }.map { PickItem.shortcut($0) }

        if items.isEmpty {
            if searchFailed {
                list.addArrangedSubview(note("Search didn't get through. Check your connection."))
                list.addArrangedSubview(pill("Retry") { [weak self] in
                    self?.searchFailed = false
                    self?.lastQuery = ""
                    self?.refreshStrip(force: true)
                })
            } else {
                list.addArrangedSubview(note(first.count < 2 ? "Keep typing…" : (searching ? "Searching…" : "No apps match “\(first)”.")))
            }
        }
        for (index, item) in items.prefix(10).enumerated() {
            let look = pickLook(item)
            list.addArrangedSubview(itemRow(symbol: look.symbol, color: look.color, name: look.name, detail: look.detail, price: look.price, best: index == 0) { [weak self] in
                self?.pickAction(item, details: details, command: text)
            })
        }
        if !searchFailed { self.search(query) }
        if words.count >= 2 && !["promptmaster", "prompt", "pm"].contains(first.lowercased()) && !shortcutHits.contains(where: { $0.key.lowercased() == text.lowercased() }) {
            planSoon(text, open: jumped)
        }
    }

    /// A website-only tool: nothing is typed or copied until the person asks, and Back returns to the results.
    private func renderWebOnly(_ app: EzyApp, into list: UIStackView) {
        let back = textButton("Back to results", symbol: "chevron.left") { [weak self] in
            self?.webOnlyApp = nil
            self?.webOnlyCopied = false
            self?.refreshStrip(force: true)
        }
        back.contentHorizontalAlignment = .leading
        list.addArrangedSubview(back)
        list.addArrangedSubview(itemRow(symbol: "safari", color: EzyLook.swatch(app.category ?? app.id), name: app.name,
                                        detail: "Runs on ezyourlife.com only", price: app.priceLabel) {})
        list.addArrangedSubview(note("This one needs the website. Your message stays as it is. Copy the link and open it in Safari."))
        let copy = pill(webOnlyCopied ? "Link copied ✓" : "Copy link", primary: !webOnlyCopied) { [weak self] in
            UIPasteboard.general.string = app.link
            Self.tapHaptic()
            UIAccessibility.post(notification: .announcement, argument: "Link copied")
            self?.webOnlyCopied = true
            self?.refreshStrip(force: true)
        }
        copy.accessibilityHint = "Copies \(app.link)"
        list.addArrangedSubview(copy)
    }

    // MARK: Designs (the real card and website catalogue, with its existing publish flow)

    private func renderDesigns(into list: UIStackView) {
        let groups: [(category: String, title: String, symbol: String)] = [
            ("festival", "FESTIVALS IN SEASON", "sparkles"),
            ("celebration", "CELEBRATIONS", "gift"),
            ("website", "WEBSITES", "globe"),
        ]
        let all = EzyShared.instantCards
        for group in groups {
            let designs = all.filter { $0.category == group.category }
            guard !designs.isEmpty else { continue }
            list.addArrangedSubview(caption(group.title))
            for design in designs {
                let themes = design.themes.map(\.label).joined(separator: ", ")
                let row = itemRow(symbol: group.symbol, color: design.themes.first?.color ?? EzyLook.tint,
                                  name: "\(design.glyph) \(design.name)",
                                  detail: "\(design.themes.count) theme\(design.themes.count == 1 ? "" : "s") · \(themes)", price: "›") { [weak self] in
                    self?.openInstantCard(design)
                }
                if instantDrafts[design.id] != nil { row.accessibilityHint = "Has your unsaved edits" }
                list.addArrangedSubview(row)
            }
        }
    }

    // MARK: Rephrase

    /// The preview is the exact scope of a rewrite. iOS sometimes provides only
    /// part of a draft. Never move the caret to try to discover other text.
    private struct Draft: Equatable {
        let document: UUID
        let before: String?
        let selection: String?
        let after: String?

        var original: String {
            if let selection, !selection.isEmpty { return selection }
            let left = before ?? ""
            return String(left.dropLast(EzyMatch.command(in: left)?.length ?? 0))
        }
        var source: String { original.trimmingCharacters(in: .whitespacesAndNewlines) }
        var selected: Bool { !(selection ?? "").isEmpty }

        func replacement(_ answer: String) -> (remove: Int, insert: String, restore: String) {
            let raw = original
            let prefix = String(raw.prefix { $0.isWhitespace })
            let suffix = String(raw.dropFirst(prefix.count + source.count))
            // The selection is replaced atomically by insertText. For a draft,
            // remove only the verified suffix and any trailing slash command.
            let restore = selected ? raw : String((before ?? "").dropFirst(prefix.count))
            let insert = (selected ? prefix : "") + answer + suffix
            return (selected ? 0 : restore.count, insert, restore)
        }
    }

    private func currentDraft() -> Draft {
        let proxy = textDocumentProxy
        return Draft(document: proxy.documentIdentifier, before: proxy.documentContextBeforeInput,
                     selection: proxy.selectedText, after: proxy.documentContextAfterInput)
    }

    private func rephraseDraft() -> String {
        if let text = textDocumentProxy.selectedText, !text.isEmpty {
            return text.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        let before = textDocumentProxy.documentContextBeforeInput ?? ""
        let length = EzyMatch.command(in: before)?.length ?? 0
        return String(before.dropLast(length)).trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func resetRewrite() {
        rewriteTask?.cancel()
        rewriteTask = nil
        rewriteID = nil
        rewriteDraft = nil
        rephraseState = .picking
        rephraseWarning = nil
        undo = nil
    }

    private func refreshRewrite() {
        refreshStrip(force: true)
        guard !UIAccessibility.isReduceMotionEnabled, !panel.isHidden else { return }
        // Animate just the content on a state change. Never snapshot the keyboard per key.
        for body in panel.subviews {
            body.alpha = 0
            body.transform = CGAffineTransform(translationX: 0, y: 6)
            UIView.animate(withDuration: 0.21, delay: 0, usingSpringWithDamping: 0.89,
                           initialSpringVelocity: 0, options: [.allowUserInteraction, .beginFromCurrentState],
                           animations: { body.alpha = 1; body.transform = .identity })
        }
    }

    private func actionRow(_ buttons: [ChipButton]) -> UIStackView {
        let row = UIStackView(arrangedSubviews: buttons)
        row.spacing = 6
        row.distribution = .fillEqually
        return row
    }

    private static let emptyDraftHint = "Type a draft or select text in the message box, then choose a style. Nothing is rewritten until you tap one."

    private func hint(_ text: String) -> UILabel {
        EzyLook.label(text, EzyLook.body(11), EzyLook.muted, lines: 0)
    }

    /// Access, sign-in, connection and credits each get their own words (EzyError), never a raw server page.
    private func friendly(_ error: Error) -> String {
        if let e = error as? EzyError { return e.localizedDescription }
        if error is URLError { return EzyError.network.localizedDescription }
        return error.localizedDescription
    }

    private func renderRephrase(into list: UIStackView) {
        if let warning = rephraseWarning {
            let w = note(warning)
            w.textColor = EzyLook.coral
            list.addArrangedSubview(w)
        }
        if let edit = undo, edit.expected == currentDraft() {
            list.addArrangedSubview(pill("↺  Undo replace") { [weak self] in self?.undoRewrite() })
        }
        switch rephraseState {
        case .picking:
            let draft = rephraseDraft()
            guard !draft.isEmpty else {
                list.addArrangedSubview(note(Self.emptyDraftHint))
                return
            }
            let selected = !(textDocumentProxy.selectedText ?? "").isEmpty
            let cost = rephraseCost == 1 ? "1 CREDIT" : "\(rephraseCost) CREDITS"
            list.addArrangedSubview(caption(selected ? "YOUR SELECTION · \(cost)" : "TEXT BEFORE THE CURSOR · \(cost)"))
            let preview = note(draft)
            preview.textColor = EzyLook.ink
            preview.numberOfLines = 3
            preview.lineBreakMode = .byTruncatingHead
            preview.accessibilityLabel = selected ? "Selected text" : "Text before the cursor"
            preview.accessibilityValue = draft
            draftLabel = preview
            list.addArrangedSubview(preview)
            if !selected, !(textDocumentProxy.documentContextAfterInput ?? "").isEmpty {
                list.addArrangedSubview(hint("Text after the cursor is left as it is. To rewrite everything, use Select All in the message box first."))
            }
            let buttons = Self.rephraseStyles.map { style -> ChipButton in
                let b = pill(style.name) { [weak self] in
                    guard let self else { return }
                    self.runRephrase(style: style, draft: self.currentDraft())
                }
                b.setImage(UIImage(systemName: style.symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 11, weight: .semibold)), for: .normal)
                b.tintColor = EzyLook.tint
                b.imageEdgeInsets = UIEdgeInsets(top: 0, left: -3, bottom: 0, right: 3)
                return b
            }
            list.addArrangedSubview(actionRow(Array(buttons.prefix(2))))
            list.addArrangedSubview(actionRow(Array(buttons[2...3])))
            list.addArrangedSubview(buttons[4])
        case .busy(let style):
            let spinner = UIActivityIndicatorView(style: .medium)
            spinner.color = EzyLook.tint
            spinner.startAnimating()
            spinner.setContentHuggingPriority(.required, for: .horizontal)
            let title = EzyLook.label("\(style)…", EzyLook.body(14, .semibold), EzyLook.ink)
            let row = UIStackView(arrangedSubviews: [spinner, title])
            row.spacing = 8
            row.alignment = .center
            list.addArrangedSubview(row)
            list.addArrangedSubview(note("Your message stays exactly as it is until you choose Replace."))
            let cancel = pill("Cancel") { [weak self] in
                self?.resetRewrite()
                self?.refreshRewrite()
            }
            cancel.accessibilityHint = "Stops this rewrite from being applied"
            list.addArrangedSubview(cancel)
        case .failed(let style, let message):
            let text = note(message)
            text.textColor = EzyLook.ink
            list.addArrangedSubview(text)
            var buttons: [ChipButton] = []
            if let style, let option = Self.rephraseStyles.first(where: { $0.name == style }) {
                buttons.append(pill("Try again", primary: true) { [weak self] in
                    guard let self else { return }
                    self.runRephrase(style: option, draft: self.currentDraft())
                })
            }
            buttons.append(pill("Choose a style") { [weak self] in self?.openHub(.rephrase) })
            list.addArrangedSubview(actionRow(buttons))
        case .result(let style, let text):
            renderRephraseResult(into: list, style: style, text: text)
        }
    }

    private func runRephrase(style: (name: String, symbol: String, option: String), draft: Draft) {
        guard hasFullAccess, EzyShared.isConnected, rewriteID == nil else { return }
        guard !draft.source.isEmpty else {
            rephraseState = .picking
            rephraseWarning = nil
            refreshRewrite()
            return
        }
        guard draft.source.utf16.count <= 6000 else {
            rephraseState = .failed(style: nil, message: "Select a shorter passage (up to about 6,000 characters) so all of it can be rewritten.")
            refreshRewrite()
            return
        }
        let id = UUID()
        rewriteID = id
        rewriteDraft = draft
        rephraseWarning = nil
        undo = nil
        rephraseState = .busy(style: style.name)
        refreshRewrite()
        let source = draft.source
        let cost = rephraseCost
        rewriteTask = Task { [weak self] in
            let next: RephraseState
            var charged: Int?
            do {
                let app = EzyApp(id: "rephrase", name: "Rephrase", credits: cost, runnable: true, url: nil, mode: "form", description: nil, category: nil)
                let plan = EzyPlan(app: app, inputs: ["text": source, "style": style.option], ready: true)
                let result = try await EzyAPI.run(plan)
                charged = result.charged
                next = .result(style: style.name, text: result.text)
            } catch {
                next = .failed(style: style.name, message: self?.friendly(error) ?? error.localizedDescription)
            }
            guard let self, !Task.isCancelled, self.rewriteID == id else { return }
            // Closed, switched tab, switched field or lost access while waiting: drop the late reply.
            guard self.textDocumentProxy.documentIdentifier == draft.document,
                  self.hubOpen || EzyMatch.command(in: self.contextBefore) != nil,
                  self.pickerTab == .rephrase, self.hasFullAccess, EzyShared.isConnected else {
                self.resetRewrite()
                self.refreshStrip(force: true)
                return
            }
            if let charged, charged > 0 { self.rephraseCost = charged }
            self.rewriteID = nil
            self.rewriteTask = nil
            self.rephraseState = next
            self.refreshRewrite()
            if case .result = next {
                UIAccessibility.post(notification: .announcement, argument: "Rewrite ready. Review it, then choose Replace, Insert or Copy.")
            }
        }
    }

    private func renderRephraseResult(into list: UIStackView, style: String, text: String) {
        let symbol = Self.rephraseStyles.first(where: { $0.name == style })?.symbol ?? "sparkles"
        let icon = UIImageView(image: UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .semibold)))
        icon.tintColor = EzyLook.tint
        icon.setContentHuggingPriority(.required, for: .horizontal)
        let name = EzyLook.label(style, EzyLook.body(13, .semibold), EzyLook.tint)
        let other = ChipButton(type: .system)
        other.setTitle("Another style", for: .normal)
        other.titleLabel?.font = EzyLook.body(12, .semibold)
        other.setTitleColor(EzyLook.muted, for: .normal)
        other.setContentHuggingPriority(.required, for: .horizontal)
        other.handler = { [weak self] in self?.openHub(.rephrase) }
        other.addTarget(other, action: #selector(ChipButton.tapped), for: .touchUpInside)
        let head = UIStackView(arrangedSubviews: [icon, name, other])
        head.spacing = 6
        head.alignment = .center
        head.heightAnchor.constraint(equalToConstant: 22).isActive = true
        list.addArrangedSubview(head)

        // The full answer scrolls inside its own box, so Replace stays in reach for a long rewrite.
        let answer = UITextView()
        answer.text = text
        answer.font = EzyLook.body(15)
        answer.textColor = EzyLook.ink
        answer.isEditable = false
        answer.isSelectable = false
        answer.isScrollEnabled = true
        answer.showsVerticalScrollIndicator = true
        answer.textContainerInset = UIEdgeInsets(top: 8, left: 6, bottom: 8, right: 6)
        EzyLook.block(answer, radius: 12, fill: EzyLook.surface)
        answer.accessibilityLabel = "Rewrite"
        answer.accessibilityValue = text
        let width = max(200, view.bounds.width - 12)
        let fit = answer.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height
        answer.heightAnchor.constraint(equalToConstant: min(max(fit, 40), 74)).isActive = true
        list.addArrangedSubview(answer)

        let replace = pill("Replace", primary: true) { [weak self] in self?.replaceDraft(with: text) }
        replace.accessibilityHint = "Swaps your draft for this rewrite. Nothing is sent."
        let insert = pill("Insert") { [weak self] in
            guard let self, let draft = self.rewriteDraft else { return }
            guard draft.document == self.textDocumentProxy.documentIdentifier,
                  (self.textDocumentProxy.selectedText ?? "").isEmpty else {
                self.rephraseWarning = "Text is selected. Tap where you want the rewrite to go, then Insert."
                self.refreshStrip(force: true)
                return
            }
            self.resetRewrite()
            self.textDocumentProxy.insertText(text)
            self.afterTyping()
        }
        let copy = pill("Copy") {}
        copy.handler = { [weak copy] in
            UIPasteboard.general.string = text
            copy?.setTitle("Copied ✓", for: .normal)
            Self.tapHaptic()
            UIAccessibility.post(notification: .announcement, argument: "Copied")
        }
        let main = UIStackView(arrangedSubviews: [replace, insert, copy])
        main.spacing = 6
        main.distribution = .fill
        insert.widthAnchor.constraint(equalTo: copy.widthAnchor).isActive = true
        replace.widthAnchor.constraint(equalTo: insert.widthAnchor, multiplier: 1.45).isActive = true
        list.addArrangedSubview(main)

        let cost = rephraseCost
        let save = textButton("Save to Files", symbol: "folder") { [weak self] in self?.exportText(text, name: "Rephrase \(style)") }
        let again = textButton("Regenerate · \(cost) credit\(cost == 1 ? "" : "s")", symbol: "arrow.clockwise") { [weak self] in
            guard let self, let draft = self.rewriteDraft, let option = Self.rephraseStyles.first(where: { $0.name == style }) else { return }
            guard draft == self.currentDraft() else { return self.rephraseMoved() }
            self.runRephrase(style: option, draft: draft)
        }
        list.addArrangedSubview(actionRow([save, again]))
    }

    /// A quiet, unfilled button with a symbol (secondary actions under the main row).
    private func textButton(_ title: String, symbol: String, _ action: @escaping () -> Void) -> ChipButton {
        let b = ChipButton(type: .system)
        b.setTitle(title, for: .normal)
        b.setImage(UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .semibold)), for: .normal)
        b.imageEdgeInsets = UIEdgeInsets(top: 0, left: -4, bottom: 0, right: 4)
        b.tintColor = EzyLook.ink
        b.titleLabel?.font = EzyLook.body(13, .semibold)
        b.titleLabel?.adjustsFontSizeToFitWidth = true
        b.titleLabel?.minimumScaleFactor = 0.8
        b.setTitleColor(EzyLook.ink, for: .normal)
        b.heightAnchor.constraint(equalToConstant: 36).isActive = true
        b.accessibilityLabel = title
        b.handler = action
        b.addTarget(b, action: #selector(ChipButton.tapped), for: .touchUpInside)
        return b
    }

    private func replaceDraft(with text: String) {
        guard let draft = rewriteDraft, draft == currentDraft(), !draft.source.isEmpty, !text.isEmpty else {
            return rephraseMoved()
        }
        let edit = draft.replacement(text)
        resetRewrite()
        for _ in 0..<edit.remove { textDocumentProxy.deleteBackward() }
        textDocumentProxy.insertText(edit.insert)
        let updated = currentDraft()
        if updated.document == draft.document, !updated.selected,
           updated.before?.hasSuffix(edit.insert) == true, updated.after == draft.after {
            undo = (updated, edit.insert, edit.restore)
        }
        Self.tapHaptic()
        UIAccessibility.post(notification: .announcement, argument: "Replaced. Undo is available.")
        updateAutoShift()
        buildKeys()
        refreshRewrite()
    }

    private func undoRewrite() {
        guard let edit = undo else { return }
        undo = nil
        guard edit.expected == currentDraft(), edit.expected.before?.hasSuffix(edit.inserted) == true else {
            rephraseWarning = "The message changed after Replace, so Undo was skipped. Nothing was removed."
            refreshStrip(force: true)
            return
        }
        for _ in 0..<edit.inserted.count { textDocumentProxy.deleteBackward() }
        textDocumentProxy.insertText(edit.original)
        rephraseWarning = nil
        afterTyping()
    }

    private func rephraseMoved() {
        // Keep the answer on screen for Copy or Save, even when the field changed.
        rephraseWarning = "Your message changed while this was ready, so nothing was replaced. Copy or Save still work."
        refreshStrip(force: true)
    }
    private var searching = false

    private func search(_ word: String) {
        guard word.count >= 2, word != lastQuery else { return }
        lastQuery = word
        appResults = []
        searching = true
        searchTask?.cancel()
        searchTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 120_000_000)
            if Task.isCancelled { return }
            let found = try? await EzyAPI.searchApps(word)
            await MainActor.run {
                guard let self, !Task.isCancelled, self.lastQuery == word else { return }
                self.searching = false
                self.searchFailed = found == nil
                self.appResults = found ?? []
                self.refreshStrip(force: true)
            }
        }
    }

    /// Works out the app for the words after "/" once the person pauses (free; nothing runs).
    private func planSoon(_ text: String, open: Bool) {
        guard text != plannedText else { return }
        plannedText = text
        planTask?.cancel()
        planTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: open ? 120_000_000 : 600_000_000)
            if Task.isCancelled { return }
            guard let plan = try? await EzyAPI.plan(text), plan.app != nil else { return }
            await MainActor.run {
                guard let self, !Task.isCancelled, self.card == nil, self.busy == nil, self.pickerTab == .apps, !self.hubDismissed,
                      EzyMatch.command(in: self.textDocumentProxy.documentContextBeforeInput)?.text == text else { return }
                self.suggestion = (text, plan)
                if open { self.openCard(plan, text: text) } else { self.refreshStrip() }
            }
        }
    }

    /// An app chip was tapped: open its card with what is already known.
    private func prepare(app: EzyApp, text: String) {
        planTask?.cancel()
        let document = textDocumentProxy.documentIdentifier
        busy = "Getting \(app.name) ready…"
        refreshStrip()
        let command = EzyMatch.command(in: textDocumentProxy.documentContextBeforeInput)?.text
        Task { [weak self] in
            do {
                let plan = try await EzyAPI.plan(text, appId: app.id)
                await MainActor.run {
                    self?.busy = nil
                    guard let self else { return }
                    guard document == self.textDocumentProxy.documentIdentifier,
                          EzyMatch.command(in: self.textDocumentProxy.documentContextBeforeInput)?.text == command else {
                        self.refreshStrip(force: true)
                        return
                    }
                    // A tap always opens the app that was tapped. If planning came back empty or picked another
                    // app (an older server), open it with its own boxes only, never borrowed values.
                    var form = plan
                    if plan.app?.id != app.id {
                        form = EzyPlan(app: app, inputs: [:], ready: false, fields: plan.app?.id == nil ? plan.fields : nil)
                    }
                    self.openCard(form, text: command ?? "")
                }
            } catch {
                await MainActor.run {
                    self?.busy = nil
                    self?.notice = self?.friendly(error)
                    self?.refreshStrip()
                }
            }
        }
    }

    private func openCard(_ plan: EzyPlan, text: String) {
        guard let app = plan.app else {
            notice = plan.message ?? "This app is unavailable."
            refreshStrip(force: true)
            return
        }
        var fields = plan.fields ?? []
        var values = plan.inputs ?? [:]
        if fields.isEmpty {
            // Apps without boxes take one request.
            fields = [EzyField(key: Self.promptKey, label: "What to make", type: "text", required: true, placeholder: nil, options: nil)]
            values[Self.promptKey] = plan.prompt ?? ""
        }
        for field in fields where (values[field.key] ?? "").isEmpty {
            if let d = field.defaultValue, !d.isEmpty { values[field.key] = d }
            else if field.type == "date" { values[field.key] = Self.today() }
        }
        planTask?.cancel()
        suggestion = nil
        editingKey = nil
        pickingKey = nil
        pickedAssets = []
        card = Card(plan: plan, app: app, fields: fields, values: values, fromProfile: Set(plan.fromProfile ?? []), commandText: text)
        card?.startedWithSlash = EzyMatch.command(in: textDocumentProxy.documentContextBeforeInput) != nil
        let fallback = card?.isWizard == true ? "pdf" : "text" // read before writing to `card`
        card?.format = EzyShared.store.string(forKey: "format.\(app.id)") ?? fallback
        page = .letters
        afterTyping()
    }

    private static func today() -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    private func closeCard() {
        notice = nil
        card = nil
        editingKey = nil
        pickingKey = nil
        plannedText = ""
        afterTyping()
    }

    private func finishEditing() {
        focusKey = editingKey
        editingKey = nil
        page = .letters
        afterTyping()
    }

    private var currentFieldIsList: Bool {
        guard let key = editingKey, let field = card?.fields.first(where: { $0.key == key }) else { return false }
        return field.type == "rows" || field.type == "textarea" || field.type == "longtext"
    }

    /// The person said or typed more after the command while the card is open: fill the boxes they haven't touched.
    private func cardFollowsText() {
        guard let current = card else { return }
        guard let command = EzyMatch.command(in: textDocumentProxy.documentContextBeforeInput) else {
            // Recents can open a form without a slash in the host field.
            if current.commandText.isEmpty && !current.startedWithSlash { return }
            // The message was sent or the command deleted.
            card = nil
            pickingKey = nil
            pickedAssets = []
            afterTyping()
            return
        }
        guard command.text != current.commandText else { return }
        card?.commandText = command.text
        let appId = current.app.id
        planTask?.cancel()
        planTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 600_000_000)
            if Task.isCancelled { return }
            guard let plan = try? await EzyAPI.plan(command.text, appId: appId) else { return }
            await MainActor.run {
                guard let self, !Task.isCancelled, var card = self.card, card.app.id == appId, card.commandText == command.text else { return }
                for (key, value) in plan.inputs ?? [:] where !card.edited.contains(key) && !value.isEmpty {
                    if card.values[key] != value {
                        card.values[key] = value
                        if (plan.fromProfile ?? []).contains(key) { card.fromProfile.insert(key) } else { card.fromProfile.remove(key) }
                    }
                }
                if card.fields.first?.key == Self.promptKey, !card.edited.contains(Self.promptKey) {
                    card.values[Self.promptKey] = plan.prompt ?? command.text
                }
                self.card = card
                self.afterTyping()
            }
        }
    }

    private func generate() {
        guard let current = card, busy == nil else { return }
        notice = nil
        let empty: (EzyField) -> Bool = { ($0.required ?? false) && (current.values[$0.key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
        if let missing = current.fields.first(where: empty) {
            if missing.type == "image" || missing.type == "images" { choosePhoto(for: missing.key); return }
            if missing.type == "pdf" { takeCopiedPDF(for: missing.key); return }
            if current.isWizard, let i = current.sectionNames.firstIndex(of: missing.section ?? "Details") { card?.step = i }
            stashedOffset = cardScroll?.contentOffset
            editingKey = missing.key
            afterTyping()
            return
        }
        let target = currentDraft()
        lastText = nil
        hubOpen = false
        pickerTab = .apps
        var plan = current.plan
        if current.fields.first?.key == Self.promptKey {
            plan.prompt = current.values[Self.promptKey]
            plan.inputs = nil
        } else {
            plan.inputs = current.values.filter { !$0.value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
        }
        card = nil
        editingKey = nil
        busy = current.app.id == "tool-1" && current.isWizard ? "Building GST Invoice PDF…" : "Making your \(current.app.name)…"
        afterTyping()
        if current.app.mode == "device" {
            runOnDevice(current.app, values: current.values, target: target)
            return
        }
        if current.app.mode == "coach" {
            startCoach(current)
            return
        }
        Task { [weak self] in
            do {
                let result = try await EzyAPI.run(plan)
                var photos: [Data] = []
                if let link = result.imageURL {
                    for source in result.images ?? [link] {
                        guard let bytes = await EzyClipboard.imageBytes(source),
                              CGImageSourceCreateWithData(bytes as CFData, nil) != nil else {
                            throw EzyError.server("Image unavailable. Check your connection.")
                        }
                        photos.append(bytes)
                    }
                }
                let wantsPDF = current.format == "pdf" && current.offersPDF && result.imageURL == nil && !result.text.isEmpty
                var pdf: Data?
                if wantsPDF {
                    let letter = EzyPDF.template(id: current.app.id, name: current.app.name) == .letter
                    let profile = letter ? await EzyAPI.profile() : [:]
                    pdf = EzyPDF.make(appId: current.app.id, title: current.app.name, markdown: result.text, profile: profile)
                }
                await MainActor.run {
                    guard let self else { return }
                    self.busy = nil
                    guard target.document == self.textDocumentProxy.documentIdentifier else {
                        self.refreshStrip(force: true)
                        return
                    }
                    if let pdf {
                        EzyClipboard.copyPDF(pdf, name: current.app.name)
                        self.deliver("", named: current.app.name, to: target)
                        self.showOutcome(current.app, data: [pdf], type: "com.adobe.pdf", charged: result.charged)
                    } else if !photos.isEmpty {
                        let items: [[String: Any]] = photos.compactMap { data in
                            guard let source = CGImageSourceCreateWithData(data as CFData, nil),
                                  let type = CGImageSourceGetType(source) else { return nil }
                            return [type as String: data]
                        }
                        UIPasteboard.general.setItems(items)
                        self.deliver(EzyChat.forChat(result.text), named: current.app.name, to: target)
                        self.showOutcome(current.app, data: photos, type: "public.image", charged: result.charged)
                    } else {
                        self.deliver(EzyChat.forChat(result.text), named: current.app.name, to: target)
                    }
                    self.refreshStrip()
                }
            } catch {
                await MainActor.run {
                    self?.busy = nil
                    // Nothing typed is lost: the form comes back as it was.
                    if self?.card == nil { self?.card = current }
                    self?.notice = self?.friendly(error)
                    self?.refreshStrip()
                }
            }
        }
    }

    /// Photo tools: the work happens on the phone, the server only charges the run.
    private func runOnDevice(_ app: EzyApp, values: [String: String], target: Draft) {
        Task { [weak self] in
            do {
                let output = try await EzyPhoto.run(app.id, values: values)
                try await EzyAPI.chargeDevice(app.id)
                await MainActor.run {
                    guard let self else { return }
                    self.busy = nil
                    guard target.document == self.textDocumentProxy.documentIdentifier else {
                        self.refreshStrip(force: true)
                        return
                    }
                    switch output {
                    case let .image(data, type):
                        if type == "com.adobe.pdf" { EzyClipboard.copyPDF(data, name: app.name) }
                        else { UIPasteboard.general.setData(data, forPasteboardType: type) }
                        self.deliver("", named: app.name, to: target)
                        self.showOutcome(app, data: [data], type: type, charged: app.credits)
                    case let .images(list, type):
                        UIPasteboard.general.setItems(list.map { [type: $0] })
                        self.deliver("", named: app.name, to: target)
                        self.showOutcome(app, data: list, type: type, charged: app.credits)
                    case let .text(text):
                        self.deliver(text, named: app.name, to: target)
                    }
                    self.refreshStrip()
                }
            } catch {
                await MainActor.run {
                    self?.busy = nil
                    self?.notice = error.localizedDescription
                    self?.refreshStrip()
                }
            }
        }
    }

    /// Replaces "/command…" (everything from the slash to the cursor) with the text.
    private func replaceCommand(with text: String) {
        let length = EzyMatch.command(in: textDocumentProxy.documentContextBeforeInput)?.length ?? 0
        for _ in 0..<length { textDocumentProxy.deleteBackward() }
        textDocumentProxy.insertText(text)
        plannedText = ""
        suggestion = nil
        lastWordCount = 0
        afterTyping()
    }

    private func insertLastResult(_ result: EzyResult) {
        if result.imageURL != nil {
            Task { await EzyClipboard.copy(result) }
            notice = Self.pasteImage
        }
        if !result.text.isEmpty { textDocumentProxy.insertText(result.text) }
        EzyShared.lastResult = nil
        afterTyping()
    }

    // MARK: The details card

    private var showsCard: Bool { outcome != nil || (card != nil && editingKey == nil) }

    private func applyMode() {
        let showCard = showsCard
        let wasShowingCard = cardShown
        cardShown = showCard
        cardView.isUserInteractionEnabled = showCard // a fading card must not eat the next key taps
        view.backgroundColor = EzyLook.canvas
        if showCard { setPanel(0) } else { setPanel(panelHeight?.constant ?? 0) }
        let showingOutcome = outcome != nil
        if showCard {
            let renderContent = {
                if showingOutcome { self.renderOutcome() } else { self.renderCard() }
                // The regular status strip is hidden while a form occupies the keyboard.
                if let message = self.notice, !showingOutcome {
                    let banner = self.pill(message + "  ×") { [weak self] in
                        self?.notice = nil
                        self?.refreshStrip(force: true)
                    }
                    banner.accessibilityHint = "Dismiss and return to the form"
                    banner.titleLabel?.numberOfLines = 2
                    banner.translatesAutoresizingMaskIntoConstraints = false
                    self.cardView.addSubview(banner)
                    NSLayoutConstraint.activate([
                        banner.topAnchor.constraint(equalTo: self.cardView.topAnchor),
                        banner.leadingAnchor.constraint(equalTo: self.cardView.leadingAnchor),
                        banner.trailingAnchor.constraint(equalTo: self.cardView.trailingAnchor),
                    ])
                }
            }
            // The result (or the return to the card) just arrived while the card was already on screen:
            // crossfade it in, instead of the AI's answer just popping into place.
            if !UIAccessibility.isReduceMotionEnabled && wasShowingCard && showingOutcome != wasShowingOutcome {
                UIView.transition(with: cardView, duration: 0.2, options: [.transitionCrossDissolve, .allowUserInteraction], animations: renderContent)
            } else {
                renderContent()
            }
        }
        wasShowingOutcome = showingOutcome

        if UIAccessibility.isReduceMotionEnabled {
            cardView.isHidden = !showCard
            keysStack.isHidden = showCard
            strip.isHidden = showCard
            if !showCard { cardView.subviews.forEach { $0.removeFromSuperview() } }
            return
        }
        guard wasShowingCard != showCard, let container = view else {
            cardView.isHidden = !showCard
            keysStack.isHidden = showCard
            strip.isHidden = showCard
            return
        }
        // Keys <-> AI card: Raycast-style slide + subtle scale + crossfade with a tight critically-damped spring.
        if showCard {
            cardView.alpha = 0
            cardView.transform = CGAffineTransform(translationX: 0, y: 12).scaledBy(x: 0.97, y: 0.97)
            cardView.isHidden = false
        } else {
            keysStack.alpha = 0
            keysStack.transform = CGAffineTransform(translationX: 0, y: 8).scaledBy(x: 0.985, y: 0.985)
            keysStack.isHidden = false
            strip.alpha = 0
            strip.isHidden = false
        }
        container.layoutIfNeeded() // commit the old frame before animating to the new one
        UIView.animate(withDuration: 0.28, delay: 0, usingSpringWithDamping: 0.86, initialSpringVelocity: 0.45,
                        options: [.curveEaseOut, .allowUserInteraction, .beginFromCurrentState], animations: {
            self.keysStack.alpha = showCard ? 0 : 1
            self.keysStack.transform = showCard ? CGAffineTransform(translationX: 0, y: 8).scaledBy(x: 0.985, y: 0.985) : .identity
            self.strip.alpha = showCard ? 0 : 1
            self.cardView.alpha = showCard ? 1 : 0
            self.cardView.transform = showCard ? .identity : CGAffineTransform(translationX: 0, y: 12).scaledBy(x: 0.97, y: 0.97)
            container.layoutIfNeeded()
        }, completion: { _ in
            let showCard = self.cardShown // the latest state, if this animation was interrupted
            self.cardView.isHidden = !showCard
            self.keysStack.isHidden = showCard
            self.strip.isHidden = showCard
            // Let go of the card's photos and previews: a keyboard has very little memory.
            if !showCard { self.cardView.subviews.forEach { $0.removeFromSuperview() } }
            self.keysStack.alpha = 1
            self.keysStack.transform = .identity
            self.strip.alpha = 1
            self.cardView.alpha = 1
            self.cardView.transform = .identity
        })
    }

    /// Shows the panel above the keys at this height (0 hides it) and sizes the keyboard to fit.
    private func setPanel(_ height: CGFloat) {
        if height == 0 { panel.subviews.forEach { $0.removeFromSuperview() } }
        let oldHeight = panelHeight?.constant ?? 0
        let newContainerHeight: CGFloat = showsCard ? 400 : 270 + (height > 0 ? height + 2 : 0)
        guard !UIAccessibility.isReduceMotionEnabled, oldHeight != height, let container = view else {
            panelHeight?.constant = height
            panel.isHidden = height == 0
            heightConstraint?.constant = newContainerHeight
            return
        }
        // Commit the old layout BEFORE changing constraints so the spring actually animates the height delta.
        container.layoutIfNeeded()
        panel.isHidden = false
        if oldHeight == 0 { panel.alpha = 0 }
        panelHeight?.constant = height
        heightConstraint?.constant = newContainerHeight
        UIView.animate(withDuration: 0.25, delay: 0, usingSpringWithDamping: 0.86, initialSpringVelocity: 0.35,
                        options: [.curveEaseOut, .allowUserInteraction, .beginFromCurrentState], animations: {
            self.panel.alpha = height > 0 ? 1 : 0
            container.layoutIfNeeded()
        }, completion: { _ in
            self.panel.isHidden = self.panelHeight?.constant == 0
            self.panel.alpha = 1
        })
    }

    private func renderCard() {
        let token = card.map { "\($0.app.id)|\($0.step)|\($0.coach == nil)" } ?? ""
        let offset = savedOffset(for: token) // read before the old scroll view goes away
        cardView.subviews.forEach { $0.removeFromSuperview() }
        guard let card else { return }
        if let key = pickingKey {
            renderPhotoPicker(for: key)
            return
        }
        if card.coach != nil {
            renderCoach(card)
            return
        }
        if card.isWizard {
            renderWizardCard(card, token: token, offset: offset)
            return
        }

        let header = cardHeader(card.app.name) { [weak self] in self?.closeCard() }

        let required = card.fields.filter { $0.required ?? false }
        let ready = required.filter { !(card.values[$0.key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }.count
        let progress = progressRow(done: ready, of: required.count)

        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        // Rows scroll only between the header and the button, never over them.
        scroll.clipsToBounds = true
        let list = UIStackView()
        list.axis = .vertical
        list.spacing = 8
        list.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(list)

        if card.offersPDF {
            list.addArrangedSubview(formatRow(card))
        }
        for field in card.fields {
            list.addArrangedSubview(fieldRow(field, card: card))
        }

        var displayPrice = card.app.priceLabel
        var footnote = "No result, no charge."
        // ProductVision 360 is charged per angle by its own function: show the real total before anything runs.
        if card.app.id == "productvision-360", let perAngle = card.app.credits {
            let angles = card.values["angles"] == "All six" ? 6 : 1
            displayPrice = "\(angles * perAngle) credits"
            if angles > 1 { footnote = "6 angles × \(perAngle) credits. Angles that fail aren't charged." }
        }
        let price = displayPrice.isEmpty ? "" : " · \(displayPrice)"
        let verb = card.app.id == "promptmaster-ai" ? "Improve prompt" : "Generate"
        let go = blockButton("\(verb)\(price)", fill: EzyLook.primary, text: .white, size: 17) { [weak self] in self?.generate() }
        go.accessibilityHint = footnote
        let note = EzyLook.label(footnote, EzyLook.body(12), EzyLook.muted)
        note.adjustsFontSizeToFitWidth = true
        note.minimumScaleFactor = 0.8
        note.textAlignment = .center

        for v in [header, progress, go, note] as [UIView] {
            v.translatesAutoresizingMaskIntoConstraints = false
            cardView.addSubview(v)
        }
        cardView.addSubview(scroll)
        NSLayoutConstraint.activate([
            header.topAnchor.constraint(equalTo: cardView.topAnchor),
            header.leadingAnchor.constraint(equalTo: cardView.leadingAnchor),
            header.trailingAnchor.constraint(equalTo: cardView.trailingAnchor),
            header.heightAnchor.constraint(equalToConstant: 40),

            progress.topAnchor.constraint(equalTo: header.bottomAnchor, constant: 2),
            progress.leadingAnchor.constraint(equalTo: cardView.leadingAnchor, constant: 4),
            progress.trailingAnchor.constraint(equalTo: cardView.trailingAnchor, constant: -4),
            progress.heightAnchor.constraint(equalToConstant: required.isEmpty ? 0 : 20),

            scroll.topAnchor.constraint(equalTo: progress.bottomAnchor, constant: 8),
            scroll.leadingAnchor.constraint(equalTo: cardView.leadingAnchor, constant: 2),
            scroll.trailingAnchor.constraint(equalTo: cardView.trailingAnchor, constant: -4),
            scroll.bottomAnchor.constraint(equalTo: go.topAnchor, constant: -10),

            list.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            list.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -4),
            list.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            list.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            list.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor),

            go.leadingAnchor.constraint(equalTo: cardView.leadingAnchor, constant: 2),
            go.trailingAnchor.constraint(equalTo: cardView.trailingAnchor, constant: -5),
            go.bottomAnchor.constraint(equalTo: note.topAnchor, constant: -4),
            go.heightAnchor.constraint(equalToConstant: 48),

            note.leadingAnchor.constraint(equalTo: cardView.leadingAnchor),
            note.trailingAnchor.constraint(equalTo: cardView.trailingAnchor),
            note.bottomAnchor.constraint(equalTo: cardView.bottomAnchor),
            note.heightAnchor.constraint(equalToConstant: 16),
        ])
        restoreScroll(scroll, token: token, offset: offset)
    }

    /// Where the form was scrolled, if it is being redrawn for the same app and step.
    private func savedOffset(for token: String) -> CGPoint? {
        guard cardScrollToken == token else { return nil }
        return cardScroll?.contentOffset ?? stashedOffset
    }
    /// The offset kept while the one-box editor covers the form (the form's views are let go meanwhile).
    private var stashedOffset: CGPoint?

    private func restoreScroll(_ scroll: UIScrollView, token: String, offset: CGPoint?) {
        cardScroll = scroll
        cardScrollToken = token
        stashedOffset = nil
        let focus = focusKey
        focusKey = nil
        guard offset != nil || focus != nil else { return }
        cardView.layoutIfNeeded()
        if let offset {
            let maxY = max(0, scroll.contentSize.height - scroll.bounds.height)
            scroll.contentOffset = CGPoint(x: 0, y: min(max(0, offset.y), maxY))
        }
        if let focus, let row = Self.find(focus, in: scroll) {
            scroll.scrollRectToVisible(row.convert(row.bounds, to: scroll).insetBy(dx: 0, dy: -8), animated: false)
            UIAccessibility.post(notification: .layoutChanged, argument: row)
        }
    }

    private static func find(_ identifier: String, in view: UIView) -> UIView? {
        if view.accessibilityIdentifier == identifier { return view }
        for sub in view.subviews { if let hit = find(identifier, in: sub) { return hit } }
        return nil
    }

    /// Opens the one-box editor for a field, remembering where the form was so it comes back to the same place.
    private func beginEditing(_ field: EzyField) {
        stashedOffset = cardScroll?.contentOffset
        editingKey = field.key
        page = field.type == "number" || field.type == "money" ? .numbers : .letters
        afterTyping()
    }

    // MARK: Multi-step wizard (Invoice Generator and, by giving their boxes a `section`, any app that
    // follows it): one section at a time, a dot for every section plus Review, Back/Continue instead of
    // one long scroll, and a dedicated line-item editor for a line-item ("items") field.

    private struct InvoiceLine {
        var name: String
        var qty: Double
        var rate: Double
        var discountPct: Double
        var taxPct: Double
        var subtotal: Double { qty * rate }
        var discountAmt: Double { subtotal * discountPct / 100 }
        var taxable: Double { subtotal - discountAmt }
        var taxAmt: Double { taxable * taxPct / 100 }
        var total: Double { taxable + taxAmt }
    }

    private static func parseNumber(_ s: String?) -> Double {
        let number = Double((s ?? "").filter { "0123456789.".contains($0) }) ?? 0
        return number.isFinite ? number : 0
    }

    /// Every "item:<id>:…" box in a section, grouped back into one item per id, in first-seen order.
    private func itemGroups(_ fields: [EzyField]) -> [(id: String, fields: [EzyField])] {
        // Full-width name, then Qty | Unit, Rate | GST, HSN/SAC | Discount.
        let order = ["name", "qty", "unit", "rate", "taxPct", "hsn", "discountPct"]
        var ids: [String] = []
        var groups: [String: [EzyField]] = [:]
        for f in fields {
            let parts = f.key.components(separatedBy: ":")
            guard parts.count == 3, parts[0] == "item" else { continue }
            if groups[parts[1]] == nil { ids.append(parts[1]) }
            groups[parts[1], default: []].append(f)
        }
        return ids.map { id in
            let sorted = (groups[id] ?? []).sorted {
                (order.firstIndex(of: $0.key.components(separatedBy: ":").last ?? "") ?? 99)
                    < (order.firstIndex(of: $1.key.components(separatedBy: ":").last ?? "") ?? 99)
            }
            return (id, sorted)
        }
    }

    private func line(for id: String, card: Card) -> InvoiceLine {
        let v: (String) -> String = { card.values["item:\(id):\($0)"] ?? "" }
        let taxPctText = v("taxPct")
        return InvoiceLine(
            name: v("name"),
            qty: Self.parseNumber(v("qty")),
            rate: Self.parseNumber(v("rate")),
            discountPct: min(100, max(0, Self.parseNumber(v("discountPct")))),
            taxPct: taxPctText.isEmpty ? 18 : Self.parseNumber(taxPctText)
        )
    }

    private static let invoiceItemTemplate: [(key: String, label: String, type: String, required: Bool, def: String?)] = [
        ("name", "Name", "text", true, nil),
        ("hsn", "HSN/SAC", "text", false, nil),
        ("qty", "Qty", "number", true, "1"),
        ("unit", "Unit", "text", false, "pcs"),
        ("rate", "Rate (₹)", "money", true, nil),
        ("discountPct", "Discount %", "number", false, nil),
        ("taxPct", "GST %", "number", false, "18"),
    ]

    private func addInvoiceItem(section: String) {
        guard var c = card else { return }
        c.itemSeq += 1
        let id = "c\(c.itemSeq)"
        for t in Self.invoiceItemTemplate {
            let f = EzyField(key: "item:\(id):\(t.key)", label: t.label, type: t.type, required: t.required, placeholder: nil, options: nil, defaultValue: t.def, help: nil, section: section)
            c.fields.append(f)
            if let def = t.def { c.values[f.key] = def }
        }
        card = c
        afterTyping()
    }

    private func removeInvoiceItem(_ id: String) {
        guard var c = card else { return }
        c.fields.removeAll { $0.key.hasPrefix("item:\(id):") }
        for key in c.values.keys where key.hasPrefix("item:\(id):") { c.values.removeValue(forKey: key) }
        card = c
        afterTyping()
    }

    private func goToStep(_ i: Int) {
        card?.step = i
        afterTyping()
    }

    /// The labelled segments: one per section, then Review, then the PDF that gets made.
    private func wizardDots(_ card: Card) -> UIView {
        let names = card.sectionNames + ["Review", "PDF"]
        let row = UIStackView()
        row.axis = .horizontal
        row.spacing = 4
        row.distribution = .fillEqually
        for (i, name) in names.enumerated() {
            let current = i == card.step
            let segment = ChipButton(type: .custom)
            segment.setTitle(name, for: .normal)
            segment.titleLabel?.font = EzyLook.body(11, current ? .bold : .medium)
            segment.titleLabel?.adjustsFontSizeToFitWidth = true
            segment.setTitleColor(current ? .white : EzyLook.ink, for: .normal)
            segment.backgroundColor = current ? EzyLook.primary : (i < card.step ? EzyLook.selected : EzyLook.surface)
            segment.layer.cornerRadius = 6
            segment.accessibilityTraits = current ? [.button, .selected] : .button
            segment.isUserInteractionEnabled = i <= card.sectionNames.count // PDF is reached by making it
            if name == "PDF" && i > card.sectionNames.count {
                // The outcome, not a step: an outline and a document symbol instead of a fill.
                segment.backgroundColor = .clear
                segment.layer.borderWidth = 1
                segment.layer.borderColor = EzyLook.border.cgColor
                segment.setImage(UIImage(systemName: "doc.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 9, weight: .semibold)), for: .normal)
                segment.tintColor = EzyLook.tint
                segment.accessibilityLabel = "PDF, made when you generate"
            }
            segment.handler = { [weak self] in self?.goToStep(i) }
            segment.addTarget(segment, action: #selector(ChipButton.tapped), for: .touchUpInside)
            row.addArrangedSubview(segment)
        }
        return row
    }

    private func wizardItemsSection(_ field: EzyField, card: Card) -> [UIView] {
        var views: [UIView] = []
        let groups = itemGroups(card.fields(inSection: field.section ?? "Items"))
        for (i, group) in groups.enumerated() {
            let line = self.line(for: group.id, card: card)
            let head = EzyLook.label("Item \(i + 1) of \(groups.count)\(line.name.isEmpty ? "" : " — \(line.name)")", EzyLook.body(13, .bold), EzyLook.ink, lines: 1)
            let remove = ChipButton(type: .system)
            remove.setTitle("Remove", for: .normal)
            remove.titleLabel?.font = EzyLook.body(12, .semibold)
            remove.setTitleColor(EzyLook.coral, for: .normal)
            remove.isHidden = groups.count <= 1
            remove.handler = { [weak self] in self?.removeInvoiceItem(group.id) }
            remove.addTarget(remove, action: #selector(ChipButton.tapped), for: .touchUpInside)
            let head1 = UIStackView(arrangedSubviews: [head, remove])
            head1.axis = .horizontal
            head1.distribution = .equalSpacing
            views.append(head1)
            var pair: [UIView] = []
            for f in group.fields {
                let box = fieldRow(f, card: card)
                if f.key.hasSuffix(":name") { views.append(box); continue }
                pair.append(box)
                if pair.count == 2 {
                    let fields = UIStackView(arrangedSubviews: pair)
                    fields.distribution = .fillEqually
                    fields.spacing = 8
                    views.append(fields)
                    pair.removeAll()
                }
            }
            views.append(contentsOf: pair)
            if line.qty > 0 && line.rate > 0 {
                let rule = UIView()
                rule.backgroundColor = EzyLook.border
                rule.heightAnchor.constraint(equalToConstant: 0.5).isActive = true
                views.append(rule)
                let breakdown = EzyLook.label("Taxable \(Self.rupees(line.taxable)) · GST \(Self.rupees(line.taxAmt))", EzyLook.body(12), EzyLook.muted)
                views.append(breakdown)
                let word = EzyLook.label("Total", EzyLook.body(16, .bold), EzyLook.ink)
                let amount = EzyLook.label(Self.rupees(line.total), EzyLook.body(18, .bold), EzyLook.ink)
                amount.textAlignment = .right
                let total = UIStackView(arrangedSubviews: [word, amount])
                total.accessibilityElements = [amount]
                amount.accessibilityLabel = "Item \(i + 1) total \(Self.rupees(line.total))"
                views.append(total)
            }
        }
        let add = blockButton("+ Add item", fill: EzyLook.surface, text: EzyLook.ink, size: 14, shadow: 2) { [weak self] in
            self?.addInvoiceItem(section: field.section ?? "Items")
        }
        add.heightAnchor.constraint(equalToConstant: 40).isActive = true
        views.append(add)
        return views
    }

    private static func rupees(_ n: Double) -> String {
        "₹" + String(format: "%.2f", n)
    }

    /// The whole invoice's numbers, computed the same deterministic way the server will, so the Review
    /// step can show a true grand total before anything is generated or charged.
    private func wizardTotals(_ card: Card) -> (taxable: Double, tax: Double, grand: Double) {
        let groups = itemGroups(card.fields.filter { $0.key.hasPrefix("item:") })
        var taxable = 0.0, tax = 0.0
        for g in groups {
            let l = line(for: g.id, card: card)
            guard l.qty > 0, l.rate > 0 else { continue }
            taxable += l.taxable
            tax += l.taxAmt
        }
        return (taxable, tax, taxable + tax)
    }

    private func wizardReviewView(_ card: Card) -> [UIView] {
        var views: [UIView] = []
        for section in card.sectionNames {
            let fields = card.fields(inSection: section).filter { !$0.key.hasPrefix("item:") && $0.type != "items" }
            // No heading over a section with nothing typed in it.
            if !fields.contains(where: { !(card.values[$0.key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }) { continue }
            let title = EzyLook.label(section.uppercased(), EzyLook.body(11, .bold), EzyLook.muted)
            views.append(title)
            for f in fields {
                let v = card.values[f.key]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                guard !v.isEmpty else { continue }
                views.append(EzyLook.label("\(f.label): \(v)", EzyLook.body(14), EzyLook.ink, lines: 2))
            }
        }
        let groups = itemGroups(card.fields.filter { $0.key.hasPrefix("item:") })
        if !groups.isEmpty {
            views.append(EzyLook.label("ITEMS", EzyLook.body(11, .bold), EzyLook.muted))
            for g in groups {
                let l = line(for: g.id, card: card)
                guard l.qty > 0, l.rate > 0 else { continue }
                let qtyText = String(format: l.qty.truncatingRemainder(dividingBy: 1) == 0 ? "%.0f" : "%.2f", l.qty)
                views.append(EzyLook.label("\(l.name) — \(qtyText) × \(Self.rupees(l.rate)) · \(String(format: "%g", l.taxPct))% GST · \(Self.rupees(l.total))", EzyLook.body(14), EzyLook.ink, lines: 2))
            }
            let t = wizardTotals(card)
            let gstType = card.values["GST type"] ?? ""
            views.append(EzyLook.label("Taxable value: \(Self.rupees(t.taxable))", EzyLook.body(13), EzyLook.muted))
            if gstType.contains("IGST") {
                views.append(EzyLook.label("IGST: \(Self.rupees(t.tax))", EzyLook.body(13), EzyLook.muted))
            } else {
                views.append(EzyLook.label("CGST: \(Self.rupees(t.tax / 2))  ·  SGST: \(Self.rupees(t.tax / 2))", EzyLook.body(13), EzyLook.muted))
            }
            views.append(EzyLook.label("Grand total: \(Self.rupees(t.grand))", EzyLook.body(16, .bold), EzyLook.ink))
        }
        return views
    }

    private func renderWizardCard(_ card: Card, token: String, offset: CGPoint?) {
        let names = card.sectionNames
        let onReview = card.step >= names.count
        let header = cardHeader(card.app.name) { [weak self] in
            guard let self else { return }
            if card.step > 0 { self.goToStep(card.step - 1) } else { self.closeCard() }
        }
        let dots = wizardDots(card)

        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        scroll.clipsToBounds = true
        let list = UIStackView()
        list.axis = .vertical
        list.spacing = 8
        list.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(list)

        if onReview {
            for v in wizardReviewView(card) { list.addArrangedSubview(v) }
        } else {
            let section = names[card.step]
            // /command expands the server's "items" descriptor into item:i1:name etc.
            // Render the group once, including Add/Remove and calculated totals.
            var grouped = false
            for f in card.fields(inSection: section) {
                if f.type == "items" || f.key.hasPrefix("item:") {
                    if grouped { continue }
                    grouped = true
                    for v in wizardItemsSection(f, card: card) { list.addArrangedSubview(v) }
                }
                else { list.addArrangedSubview(fieldRow(f, card: card)) }
            }
        }

        let last = card.step >= names.count
        let price = card.app.priceLabel.isEmpty ? "" : " · \(card.app.priceLabel)"
        let invoice = card.app.id == "tool-1"
        let nextName = card.step + 1 < names.count ? names[card.step + 1] : "Review"
        let nextTitle = !invoice ? "Continue" : (nextName == "Client" ? "Next: Customer Details" : (nextName == "Review" ? "Review Invoice" : "Next: \(nextName)"))
        let go = blockButton(last ? (invoice ? "Generate Invoice PDF\(price)" : "Make it\(price)") : nextTitle, fill: EzyLook.primary, text: .white, size: 17) { [weak self] in
            guard let self else { return }
            if last { self.generate() } else { self.goToStep(card.step + 1) }
        }

        for v in [header, dots, go] as [UIView] {
            v.translatesAutoresizingMaskIntoConstraints = false
            cardView.addSubview(v)
        }
        cardView.addSubview(scroll)
        NSLayoutConstraint.activate([
            header.topAnchor.constraint(equalTo: cardView.topAnchor),
            header.leadingAnchor.constraint(equalTo: cardView.leadingAnchor),
            header.trailingAnchor.constraint(equalTo: cardView.trailingAnchor),
            header.heightAnchor.constraint(equalToConstant: 40),

            dots.topAnchor.constraint(equalTo: header.bottomAnchor, constant: 2),
            dots.leadingAnchor.constraint(equalTo: cardView.leadingAnchor, constant: 6),
            dots.trailingAnchor.constraint(equalTo: cardView.trailingAnchor, constant: -6),
            dots.heightAnchor.constraint(equalToConstant: 36),

            scroll.topAnchor.constraint(equalTo: dots.bottomAnchor, constant: 8),
            scroll.leadingAnchor.constraint(equalTo: cardView.leadingAnchor, constant: 2),
            scroll.trailingAnchor.constraint(equalTo: cardView.trailingAnchor, constant: -4),
            scroll.bottomAnchor.constraint(equalTo: go.topAnchor, constant: -8),

            list.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            list.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -4),
            list.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            list.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            list.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor),

            go.leadingAnchor.constraint(equalTo: cardView.leadingAnchor, constant: 2),
            go.trailingAnchor.constraint(equalTo: cardView.trailingAnchor, constant: -5),
            go.bottomAnchor.constraint(equalTo: cardView.bottomAnchor, constant: -4),
            go.heightAnchor.constraint(equalToConstant: 48),
        ])
        restoreScroll(scroll, token: token, offset: offset)
    }

    /// Photo boxes (ProductVision 360): a keyboard can't open the photo library, so it uses a copied photo.
    private func takeCopiedPhoto(for key: String) {
        // Read the copied file and shrink it while decoding: a full photo decoded at once would use
        // more memory than iOS allows a keyboard.
        let board = UIPasteboard.general
        let types = ["public.jpeg", "public.png", "public.heic", "public.heif", "public.image"]
        let raw = types.lazy.compactMap { board.data(forPasteboardType: $0) }.first
        usePhoto(raw, for: key)
    }

    /// Shrinks a picture while decoding it and stores it in the photo box as a JPEG.
    private func usePhoto(_ raw: Data?, for key: String) {
        // Detail tools need the original file: shrinking it would lose the camera, date and DPI.
        if let raw, raw.count < 12_000_000, ["view-metadata", "check-dpi", "remove-metadata"].contains(card?.app.id ?? "") {
            card?.values[key] = "data:application/octet-stream;base64," + raw.base64EncodedString()
            card?.edited.insert(key)
            afterTyping()
            return
        }
        var small: UIImage?
        if let raw, let source = CGImageSourceCreateWithData(raw as CFData, nil) {
            let options: [CFString: Any] = [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: 1600,
            ]
            if let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) { small = UIImage(cgImage: cg) }
        }
        guard let resized = small else {
            notice = "No photo copied. In Photos, tap Share › Copy, then come back and tap the box again."
            afterTyping()
            return
        }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let flat = UIGraphicsImageRenderer(size: resized.size, format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: resized.size))
            resized.draw(at: .zero)
        }
        guard let data = flat.jpegData(compressionQuality: 0.9) else { return }
        card?.values[key] = "data:image/jpeg;base64," + data.base64EncodedString()
        card?.edited.insert(key)
        afterTyping()
    }

    // MARK: Photo picker (recent photos inside the keyboard)

    /// Photos access is asked for in the EZYOURLIFE app; the keyboard (with Full Access) uses the same answer.
    static var photoAccess: Bool {
        let s = PHPhotoLibrary.authorizationStatus(for: .readWrite)
        return s == .authorized || s == .limited
    }

    private func choosePhoto(for key: String) {
        guard Self.photoAccess else {
            takeCopiedPhoto(for: key)
            if card?.values[key]?.isEmpty ?? true {
                notice = "Tip: open the EZYOURLIFE app once and allow Photos, then pick photos right here."
                afterTyping()
            }
            return
        }
        pickingKey = key
        pickedAssets = []
        afterTyping()
        renderCard()
    }

    private func closePicker() {
        pickingKey = nil
        afterTyping()
        renderCard()
    }

    private func renderPhotoPicker(for key: String) {
        let options = PHFetchOptions()
        options.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: false)]
        options.fetchLimit = 60
        options.predicate = NSPredicate(format: "mediaType == %d", PHAssetMediaType.image.rawValue)
        let assets = PHAsset.fetchAssets(with: options)

        let back = ChipButton(type: .system)
        back.setTitle("‹ Back", for: .normal)
        back.titleLabel?.font = .systemFont(ofSize: 16)
        back.setTitleColor(keyTextColor, for: .normal)
        back.backgroundColor = functionKeyColor
        back.layer.cornerRadius = 8
        back.handler = { [weak self] in self?.closePicker() }
        back.addTarget(back, action: #selector(ChipButton.tapped), for: .touchUpInside)

        let pasted = ChipButton(type: .system)
        pasted.setTitle("📋 Use copied photo", for: .normal)
        pasted.titleLabel?.font = .systemFont(ofSize: 16)
        pasted.setTitleColor(keyTextColor, for: .normal)
        pasted.backgroundColor = chipColor
        pasted.layer.cornerRadius = 8
        if pickingMany {
            pasted.setTitle(pickedAssets.isEmpty ? "Tick up to \(photoLimit) photos" : "✓ Use \(pickedAssets.count) photo\(pickedAssets.count == 1 ? "" : "s")", for: .normal)
            pasted.backgroundColor = pickedAssets.isEmpty ? chipColor : brand
            pasted.setTitleColor(pickedAssets.isEmpty ? keyTextColor : .white, for: .normal)
            pasted.handler = { [weak self] in
                guard let self, !self.pickedAssets.isEmpty else { return }
                self.pickMany(self.pickedAssets, for: key)
            }
        } else {
            pasted.handler = { [weak self] in
                self?.pickingKey = nil
                self?.takeCopiedPhoto(for: key)
                self?.renderCard()
            }
        }
        pasted.addTarget(pasted, action: #selector(ChipButton.tapped), for: .touchUpInside)

        let bar = UIStackView(arrangedSubviews: [back, pasted])
        bar.axis = .horizontal
        bar.spacing = 8
        bar.translatesAutoresizingMaskIntoConstraints = false
        back.widthAnchor.constraint(equalToConstant: 92).isActive = true

        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        let grid = UIStackView()
        grid.axis = .vertical
        grid.spacing = 3
        grid.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(grid)

        let perRow = 4
        let side: CGFloat = 200
        let thumbOptions = PHImageRequestOptions()
        thumbOptions.deliveryMode = .opportunistic
        thumbOptions.resizeMode = .fast
        thumbOptions.isNetworkAccessAllowed = true
        var row: UIStackView?
        if assets.count == 0 {
            let empty = UILabel()
            empty.text = "No photos to show. Use a copied photo instead."
            empty.textColor = EzyLook.ink
            empty.font = .systemFont(ofSize: 15)
            empty.numberOfLines = 0
            grid.addArrangedSubview(empty)
        }
        for i in 0..<assets.count {
            if i % perRow == 0 {
                let r = UIStackView()
                r.axis = .horizontal
                r.spacing = 3
                r.distribution = .fillEqually
                grid.addArrangedSubview(r)
                row = r
            }
            let asset = assets.object(at: i)
            let cell = ChipButton(type: .custom)
            cell.imageView?.contentMode = .scaleAspectFill
            cell.contentHorizontalAlignment = .fill
            cell.contentVerticalAlignment = .fill
            cell.clipsToBounds = true
            cell.layer.cornerRadius = 4
            cell.backgroundColor = chipColor
            cell.heightAnchor.constraint(equalTo: cell.widthAnchor).isActive = true
            PHImageManager.default().requestImage(for: asset, targetSize: CGSize(width: side, height: side), contentMode: .aspectFill, options: thumbOptions) { [weak cell] image, _ in
                guard let image else { return }
                DispatchQueue.main.async { cell?.setImage(image, for: .normal) }
            }
            if pickedAssets.contains(asset) {
                cell.layer.borderWidth = 3
                cell.layer.borderColor = brand.cgColor
            }
            cell.handler = { [weak self] in
                guard let self else { return }
                if self.pickingMany {
                    if let i = self.pickedAssets.firstIndex(of: asset) { self.pickedAssets.remove(at: i) }
                    else if self.pickedAssets.count < self.photoLimit { self.pickedAssets.append(asset) }
                    self.renderCard()
                } else {
                    self.pickAsset(asset, for: key)
                }
            }
            cell.addTarget(cell, action: #selector(ChipButton.tapped), for: .touchUpInside)
            row?.addArrangedSubview(cell)
        }
        // Keep the last row's cells the same size as the others.
        if let row, assets.count % perRow != 0 {
            for _ in 0..<(perRow - assets.count % perRow) { row.addArrangedSubview(UIView()) }
        }

        cardView.addSubview(scroll)
        cardView.addSubview(bar)
        NSLayoutConstraint.activate([
            bar.topAnchor.constraint(equalTo: cardView.topAnchor),
            bar.leadingAnchor.constraint(equalTo: cardView.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: cardView.trailingAnchor),
            bar.heightAnchor.constraint(equalToConstant: 40),

            scroll.topAnchor.constraint(equalTo: bar.bottomAnchor, constant: 6),
            scroll.leadingAnchor.constraint(equalTo: cardView.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: cardView.trailingAnchor),
            scroll.bottomAnchor.constraint(equalTo: cardView.bottomAnchor),

            grid.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            grid.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor),
            grid.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            grid.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            grid.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor),
        ])
    }

    private func pickAsset(_ asset: PHAsset, for key: String) {
        busy = "Getting your photo…"
        afterTyping()
        let options = PHImageRequestOptions()
        options.isNetworkAccessAllowed = true
        options.deliveryMode = .highQualityFormat
        PHImageManager.default().requestImageDataAndOrientation(for: asset, options: options) { [weak self] data, _, _, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.busy = nil
                self.pickingKey = nil
                self.usePhoto(data, for: key)
                self.renderCard()
                self.refreshStrip()
            }
        }
    }

    /// Several photos for one box: each is shrunk while decoding and kept as one line of data links.
    private func pickMany(_ assets: [PHAsset], for key: String) {
        busy = "Getting \(assets.count) photos…"
        pickingKey = nil
        afterTyping()
        Task { [weak self] in
            var links: [String] = []
            for asset in assets {
                let data: Data? = await withCheckedContinuation { done in
                    let options = PHImageRequestOptions()
                    options.isNetworkAccessAllowed = true
                    options.deliveryMode = .highQualityFormat
                    PHImageManager.default().requestImageDataAndOrientation(for: asset, options: options) { d, _, _, _ in done.resume(returning: d) }
                }
                if let link = data.flatMap({ Self.smallJPEGLink($0, maxSide: 1600) }) { links.append(link) }
            }
            await MainActor.run {
                guard let self else { return }
                self.busy = nil
                self.card?.values[key] = links.joined(separator: "\n")
                self.card?.edited.insert(key)
                self.renderCard()
                self.afterTyping()
            }
        }
    }

    // MARK: Photo for a design (one photo, kept small for a card or site that people open on the web)

    /// Opens the recent-photos grid in place of the design's form, or falls back to a copied photo
    /// when Photos access hasn't been granted (asked for in the EZYOURLIFE app, same as other tools).
    private func choosePhotoForInstantCard() {
        guard Self.photoAccess else {
            takeCopiedPhotoForInstantCard()
            if instantCard?.photo == nil {
                instantCard?.error = "Tip: open the EZYOURLIFE app once and allow Photos, then pick one right here."
                refreshStrip(force: true)
            }
            return
        }
        pickingInstantPhoto = true
        refreshStrip(force: true)
    }

    private func closeInstantPhotoPicker() {
        pickingInstantPhoto = false
        refreshStrip(force: true)
    }

    /// Sends the person to the EZYOURLIFE app to pick a photo from Google Photos there (a keyboard
    /// can't host Google's sign-in and picker the way the website does), then resumes this design
    /// with that photo once they switch back — see EzyShared.pendingPhotoPick / .pickedPhoto and
    /// resumePendingPhotoPick(). Needs Full Access, like the app-switch used for other tools.
    private func openGooglePhotosForInstantCard() {
        guard let ic = instantCard, let url = URL(string: "ezyourlife://pick-photo?draft=\(ic.card.id)") else { return }
        EzyShared.pickedPhoto = nil
        EzyShared.pendingPhotoPick = EzyPendingPhotoPick(
            cardId: ic.card.id, theme: ic.theme, sender: ic.sender, recipient: ic.recipient, message: ic.message, at: Date()
        )
        pickingInstantPhoto = false
        extensionContext?.open(url, completionHandler: nil)
    }

    /// Called from viewWillAppear: brings a design's draft back exactly as it was left, with the
    /// Google Photos photo added, after a round trip to the app started by openGooglePhotosForInstantCard
    /// — even if this keyboard process was itself reclaimed while the person was away in the app.
    private func resumePendingPhotoPick() {
        guard let pending = EzyShared.pendingPhotoPick else { return }
        guard Date().timeIntervalSince(pending.at) < 600 else { // they likely gave up or moved on
            EzyShared.pendingPhotoPick = nil
            EzyShared.pickedPhoto = nil
            return
        }
        guard let picked = EzyShared.pickedPhoto, picked.cardId == pending.cardId else { return } // still over there, or picked for something else
        defer {
            EzyShared.pendingPhotoPick = nil
            EzyShared.pickedPhoto = nil
        }
        if instantCard?.card.id == pending.cardId {
            instantCard?.photo = picked.photo
            instantCard?.generatedLink = nil
            instantCard?.error = nil
        } else if let found = EzyCard.catalog.first(where: { $0.id == pending.cardId }) {
            if card != nil { closeCard() }
            var state = InstantCardState(card: found, theme: pending.theme, sender: pending.sender, recipient: pending.recipient, message: pending.message)
            state.photo = picked.photo
            instantCard = state
            pickingInstantPhoto = false
        }
    }

    private func takeCopiedPhotoForInstantCard() {
        let board = UIPasteboard.general
        let types = ["public.jpeg", "public.png", "public.heic", "public.heif", "public.image"]
        let raw = types.lazy.compactMap { board.data(forPasteboardType: $0) }.first
        useInstantPhoto(raw)
    }

    /// Shrinks the photo to a size that suits a card or website (not full detail) and stores it ready to publish.
    private func useInstantPhoto(_ raw: Data?) {
        guard let raw, let link = Self.instantCardPhotoLink(raw) else {
            instantCard?.error = "No photo copied. In Photos, tap Share › Copy, then come back and tap Photo again."
            refreshStrip(force: true)
            return
        }
        instantCard?.photo = link
        instantCard?.generatedLink = nil
        instantCard?.error = nil
        refreshStrip(force: true)
    }

    private func pickInstantAsset(_ asset: PHAsset) {
        busy = "Getting your photo…"
        afterTyping()
        let options = PHImageRequestOptions()
        options.isNetworkAccessAllowed = true
        options.deliveryMode = .highQualityFormat
        PHImageManager.default().requestImageDataAndOrientation(for: asset, options: options) { [weak self] data, _, _, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.busy = nil
                self.pickingInstantPhoto = false
                self.useInstantPhoto(data)
            }
        }
    }

    /// The same recent-photos grid as a device app's photo box, kept to one photo, writing into
    /// the open design instead of a form field.
    private func renderInstantPhotoPicker() {
        let list = hubBody()
        let back = pill("‹ Back") { [weak self] in self?.closeInstantPhotoPicker() }
        let pasted = pill("📋 Use copied photo") { [weak self] in
            self?.pickingInstantPhoto = false
            self?.takeCopiedPhotoForInstantCard()
        }
        list.addArrangedSubview(actionRow([back, pasted]))
        if hasFullAccess {
            let google = pill("🖼️ From Google Photos") { [weak self] in self?.openGooglePhotosForInstantCard() }
            list.addArrangedSubview(actionRow([google]))
            list.addArrangedSubview(note("Switches to the EZYOURLIFE app to pick, then come back here — your design stays just as you left it."))
        }

        let options = PHFetchOptions()
        options.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: false)]
        options.fetchLimit = 60
        options.predicate = NSPredicate(format: "mediaType == %d", PHAssetMediaType.image.rawValue)
        let assets = PHAsset.fetchAssets(with: options)
        if assets.count == 0 {
            list.addArrangedSubview(note("No photos to show. Use a copied photo instead."))
            return
        }

        let grid = UIStackView()
        grid.axis = .vertical
        grid.spacing = 3
        let perRow = 4
        let side: CGFloat = 200
        let thumbOptions = PHImageRequestOptions()
        thumbOptions.deliveryMode = .opportunistic
        thumbOptions.resizeMode = .fast
        thumbOptions.isNetworkAccessAllowed = true
        var row: UIStackView?
        for i in 0..<assets.count {
            if i % perRow == 0 {
                let r = UIStackView()
                r.axis = .horizontal
                r.spacing = 3
                r.distribution = .fillEqually
                grid.addArrangedSubview(r)
                row = r
            }
            let asset = assets.object(at: i)
            let cell = ChipButton(type: .custom)
            cell.imageView?.contentMode = .scaleAspectFill
            cell.contentHorizontalAlignment = .fill
            cell.contentVerticalAlignment = .fill
            cell.clipsToBounds = true
            cell.layer.cornerRadius = 4
            cell.backgroundColor = EzyLook.raised
            cell.heightAnchor.constraint(equalTo: cell.widthAnchor).isActive = true
            PHImageManager.default().requestImage(for: asset, targetSize: CGSize(width: side, height: side), contentMode: .aspectFill, options: thumbOptions) { [weak cell] image, _ in
                guard let image else { return }
                DispatchQueue.main.async { cell?.setImage(image, for: .normal) }
            }
            cell.handler = { [weak self] in self?.pickInstantAsset(asset) }
            cell.addTarget(cell, action: #selector(ChipButton.tapped), for: .touchUpInside)
            row?.addArrangedSubview(cell)
        }
        if let row, assets.count % perRow != 0 {
            for _ in 0..<(perRow - assets.count % perRow) { row.addArrangedSubview(UIView()) }
        }
        list.addArrangedSubview(grid)
    }

    private static func pastedPreview() -> UIImage? {
        let board = UIPasteboard.general
        guard let data = ["public.png", "public.jpeg", "public.image"].lazy.compactMap({ board.data(forPasteboardType: $0) }).first,
              let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 400,
        ]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary).map { UIImage(cgImage: $0) }
    }

    private static func smallJPEGLink(_ raw: Data, maxSide: Int, quality: CGFloat = 0.85) -> String? {
        guard let source = CGImageSourceCreateWithData(raw as CFData, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxSide,
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
              let data = UIImage(cgImage: cg).jpegData(compressionQuality: quality) else { return nil }
        return "data:image/jpeg;base64," + data.base64EncodedString()
    }

    /// A card/site's whole saved page is capped server-side at 400,000 bytes (text fields plus this
    /// photo), so this shrinks progressively until the data URI safely fits, rather than risking a
    /// publish that is rejected only after the person has already chosen and waited for a photo.
    private static func instantCardPhotoLink(_ raw: Data) -> String? {
        let budget = 300_000 // leaves headroom under the 400,000-byte column limit for the rest of the content
        for (side, quality) in [(900, 0.7), (700, 0.65), (520, 0.6), (360, 0.55)] as [(Int, CGFloat)] {
            if let link = smallJPEGLink(raw, maxSide: side, quality: quality), link.utf8.count <= budget { return link }
        }
        return nil
    }

    // MARK: Coaching sessions in the keyboard

    private func startCoach(_ current: Card) {
        busy = "Starting \(current.app.name)…"
        afterTyping()
        let inputs = current.values.filter { !$0.value.isEmpty && $0.key != Self.promptKey }
        Task { [weak self] in
            do {
                let (text, ticket) = try await EzyAPI.coach(current.app.id, action: "start", inputs: inputs)
                await MainActor.run {
                    guard let self else { return }
                    self.busy = nil
                    var next = current
                    next.coach = Coach(ticket: ticket ?? "", messages: [["role": "assistant", "content": text]])
                    next.fields = [EzyField(key: Self.replyKey, label: "Your answer", type: "textarea", required: false, placeholder: "Type or dictate your answer", options: nil)]
                    next.values = [:]
                    self.card = next
                    self.afterTyping()
                    self.renderCard()
                }
            } catch {
                await MainActor.run {
                    self?.busy = nil
                    self?.notice = error.localizedDescription
                    self?.refreshStrip()
                }
            }
        }
    }

    private func sendCoach(wrap: Bool) {
        guard var current = card, var coach = current.coach else { return }
        let answer = (current.values[Self.replyKey] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if !wrap {
            guard !answer.isEmpty else { editingKey = Self.replyKey; afterTyping(); return }
            coach.messages.append(["role": "user", "content": answer])
        }
        coach.waiting = true
        current.coach = coach
        current.values[Self.replyKey] = ""
        card = current
        renderCard()
        let id = current.app.id
        Task { [weak self] in
            do {
                let (text, _) = try await EzyAPI.coach(id, action: wrap ? "wrap" : "turn", ticket: coach.ticket, messages: coach.messages)
                await MainActor.run {
                    guard let self else { return }
                    if wrap {
                        self.card = nil
                        self.replaceCommand(with: EzyChat.forChat(text))
                        self.notice = "✓ Session summary is in. Tap to close."
                        self.refreshStrip()
                        return
                    }
                    coach.messages.append(["role": "assistant", "content": text])
                    coach.waiting = false
                    self.card?.coach = coach
                    self.renderCard()
                }
            } catch {
                await MainActor.run {
                    guard let self else { return }
                    coach.waiting = false
                    if !wrap { coach.messages.removeLast() ; self.card?.values[Self.replyKey] = answer }
                    self.card?.coach = coach
                    self.notice = error.localizedDescription
                    self.renderCard()
                    self.refreshStrip()
                }
            }
        }
    }

    private func renderCoach(_ card: Card) {
        guard let coach = card.coach else { return }
        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        let list = UIStackView()
        list.axis = .vertical
        list.spacing = 6
        list.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(list)

        // The last few messages, newest at the bottom.
        for m in coach.messages.suffix(4) {
            let mine = m["role"] == "user"
            let bubble = UILabel()
            bubble.numberOfLines = 0
            bubble.font = .systemFont(ofSize: 14)
            bubble.text = (mine ? "You: " : "🧑‍🏫 ") + EzyChat.forChat(m["content"] ?? "").replacingOccurrences(of: "*", with: "")
            bubble.textColor = mine ? keyTextColor : EzyLook.ink
            bubble.backgroundColor = mine ? chipColor : brand.withAlphaComponent(0.12)
            bubble.layer.cornerRadius = 8
            bubble.clipsToBounds = true
            let wrap = UIView()
            wrap.addSubview(bubble)
            bubble.translatesAutoresizingMaskIntoConstraints = false
            NSLayoutConstraint.activate([
                bubble.topAnchor.constraint(equalTo: wrap.topAnchor),
                bubble.bottomAnchor.constraint(equalTo: wrap.bottomAnchor),
                bubble.leadingAnchor.constraint(equalTo: wrap.leadingAnchor, constant: 4),
                bubble.trailingAnchor.constraint(equalTo: wrap.trailingAnchor, constant: -4),
            ])
            list.addArrangedSubview(wrap)
        }
        if coach.waiting {
            let thinking = UILabel()
            thinking.text = "Thinking…"
            thinking.font = .italicSystemFont(ofSize: 14)
            thinking.textColor = EzyLook.ink
            list.addArrangedSubview(thinking)
        } else if let reply = card.fields.first {
            list.addArrangedSubview(fieldRow(reply, card: card))
        }

        func button(_ title: String, primary: Bool = false, _ action: @escaping () -> Void) -> ChipButton {
            let b = ChipButton(type: .system)
            b.setTitle(title, for: .normal)
            b.titleLabel?.font = .systemFont(ofSize: 15, weight: primary ? .semibold : .regular)
            b.setTitleColor(primary ? .white : keyTextColor, for: .normal)
            b.backgroundColor = primary ? brand : functionKeyColor
            b.layer.cornerRadius = 8
            b.handler = action
            b.addTarget(b, action: #selector(ChipButton.tapped), for: .touchUpInside)
            return b
        }
        let last = coach.messages.last(where: { $0["role"] == "assistant" })?["content"] ?? ""
        let bar = UIStackView(arrangedSubviews: [
            button("End") { [weak self] in self?.closeCard() },
            button("Paste reply") { [weak self] in self?.textDocumentProxy.insertText(EzyChat.forChat(last)) },
            button("Summary") { [weak self] in self?.sendCoach(wrap: true) },
            button("Send ➤", primary: true) { [weak self] in self?.sendCoach(wrap: false) },
        ])
        bar.axis = .horizontal
        bar.spacing = 6
        bar.distribution = .fillProportionally
        bar.translatesAutoresizingMaskIntoConstraints = false

        cardView.addSubview(scroll)
        cardView.addSubview(bar)
        NSLayoutConstraint.activate([
            scroll.topAnchor.constraint(equalTo: cardView.topAnchor),
            scroll.leadingAnchor.constraint(equalTo: cardView.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: cardView.trailingAnchor),
            scroll.bottomAnchor.constraint(equalTo: bar.topAnchor, constant: -6),
            list.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            list.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor),
            list.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            list.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            list.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor),
            bar.leadingAnchor.constraint(equalTo: cardView.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: cardView.trailingAnchor),
            bar.bottomAnchor.constraint(equalTo: cardView.bottomAnchor),
            bar.heightAnchor.constraint(equalToConstant: 44),
        ])
        // Show the newest message.
        DispatchQueue.main.async {
            scroll.layoutIfNeeded()
            let bottom = max(0, scroll.contentSize.height - scroll.bounds.height)
            scroll.setContentOffset(CGPoint(x: 0, y: bottom), animated: false)
        }
    }

    /// PDF tools read the PDF the person copied (Files › Share › Copy).
    private func takeCopiedPDF(for key: String) {
        guard let data = UIPasteboard.general.data(forPasteboardType: "com.adobe.pdf"), PDFDocument(data: data) != nil else {
            notice = "No PDF copied. In Files, tap and hold the PDF, tap Share › Copy, then tap the box again."
            afterTyping()
            return
        }
        guard data.count <= 15_000_000 else {
            notice = "That PDF is over 15 MB, too big for the keyboard. Use ezyourlife.com for it."
            afterTyping()
            return
        }
        card?.values[key] = "data:application/pdf;base64," + data.base64EncodedString()
        card?.edited.insert(key)
        afterTyping()
    }

    /// "How do you want it?": typed into the chat, or as a PDF to paste. Remembered per app.
    private func formatRow(_ card: Card) -> UIView {
        let label = EzyLook.label("GET IT AS", EzyLook.body(11, .bold), EzyLook.muted)
        var views: [UIView] = [label]
        for (value, title) in [("text", "Text in chat"), ("pdf", "PDF")] {
            let on = card.format == value
            let b = chip(title, on: on) { [weak self] in
                guard let self, self.card != nil else { return }
                self.card?.format = value
                EzyShared.store.set(value, forKey: "format.\(card.app.id)")
                self.renderCard()
            }
            views.append(b)
        }
        views.append(UIView())
        let row = UIStackView(arrangedSubviews: views)
        row.axis = .horizontal
        row.spacing = 8
        row.alignment = .center
        row.heightAnchor.constraint(equalToConstant: 40).isActive = true
        return row
    }

    private func fieldRow(_ field: EzyField, card: Card) -> UIView {
        let value = (card.values[field.key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let required = field.required ?? false
        let filled = !value.isEmpty

        let title = NSMutableAttributedString(string: field.label, attributes: [.font: EzyLook.body(14, .semibold), .foregroundColor: EzyLook.ink])
        if card.fromProfile.contains(field.key) {
            title.append(NSAttributedString(string: " · from your profile", attributes: [.font: EzyLook.body(13), .foregroundColor: EzyLook.tint]))
        }
        let shown: String
        var hintColor = EzyLook.muted
        switch field.type {
        case "images":
            let count = filled ? value.components(separatedBy: "\n").count : 0
            shown = count == 0 ? "Tap to pick photos" : "\(count) photo\(count == 1 ? "" : "s") added · tap to change"
        case "pdf":
            shown = filled ? "PDF added · tap to use the one you copied now" : "Copy a PDF, then tap here"
        case "image":
            let library = Self.photoAccess
            shown = filled
                ? (library ? "Photo added · tap to change" : "Photo added · tap to use the one you copied now")
                : (library ? "Tap to pick a photo" : "Copy a photo, then tap here")
        default:
            if filled { shown = value; hintColor = EzyLook.ink }
            else { shown = required ? "Tap to add" : (field.placeholder.map { "Optional, e.g. \($0)" } ?? "Optional") }
        }
        if !filled && required { hintColor = EzyLook.tint }
        var detail: UIView = EzyLook.label(shown, EzyLook.body(14, filled ? .regular : .semibold), hintColor, lines: 2)
        if field.type == "image", filled {
            // A visible Change action beside the preview (the whole row stays one big tap target).
            let change = PadLabel()
            change.insets = UIEdgeInsets(top: 6, left: 14, bottom: 6, right: 14)
            change.text = Self.photoAccess ? "Change" : "Use copied photo"
            change.font = EzyLook.body(14, .semibold)
            change.textColor = EzyLook.tint
            EzyLook.block(change, radius: 10, fill: EzyLook.raised)
            change.clipsToBounds = true
            let wrap = UIStackView(arrangedSubviews: [change, UIView()])
            wrap.axis = .horizontal
            detail = wrap
        }
        let titleLabel = UILabel()
        titleLabel.attributedText = title
        titleLabel.numberOfLines = 0

        // Pair status colour with a symbol, a prompt or an explicit Optional label.
        let dot = UIView()
        EzyLook.block(dot, radius: 11, fill: filled ? EzyLook.success : (required ? EzyLook.coral : EzyLook.raised))
        dot.widthAnchor.constraint(equalToConstant: 22).isActive = true
        dot.heightAnchor.constraint(equalToConstant: 22).isActive = true
        if filled {
            let tick = UIImageView(image: UIImage(systemName: "checkmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 11, weight: .black)))
            tick.tintColor = EzyLook.ink
            tick.translatesAutoresizingMaskIntoConstraints = false
            dot.addSubview(tick)
            tick.centerXAnchor.constraint(equalTo: dot.centerXAnchor).isActive = true
            tick.centerYAnchor.constraint(equalTo: dot.centerYAnchor).isActive = true
        }

        let texts = UIStackView(arrangedSubviews: [titleLabel, detail])
        texts.axis = .vertical
        texts.spacing = 1
        if !filled && !required { dot.isHidden = true }
        let line = UIStackView(arrangedSubviews: [dot, texts])
        if field.type == "image", filled, value.hasPrefix("data:image/"), let comma = value.firstIndex(of: ","),
           let data = Data(base64Encoded: String(value[value.index(after: comma)...])),
           let source = CGImageSourceCreateWithData(data as CFData, nil) {
            let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                         kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 224]
            if let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, opts as CFDictionary) {
                let photo = UIImageView(image: UIImage(cgImage: cg))
                photo.layer.cornerRadius = 10
                photo.clipsToBounds = true
                photo.contentMode = .scaleAspectFit
                photo.widthAnchor.constraint(equalToConstant: 84).isActive = true
                photo.heightAnchor.constraint(equalToConstant: 76).isActive = true
                dot.isHidden = true
                line.insertArrangedSubview(photo, at: 0)
            }
        }
        line.axis = .horizontal
        line.spacing = 10
        line.alignment = .center
        line.isUserInteractionEnabled = false

        let row = ChipButton(type: .custom)
        row.accessibilityIdentifier = field.key
        row.accessibilityLabel = field.label
        row.accessibilityValue = shown
        EzyLook.block(row, radius: 14, fill: EzyLook.surface)
        line.translatesAutoresizingMaskIntoConstraints = false
        row.addSubview(line)
        var rows: [UIView] = [line]
        // Choices show as chips right in the row (sizes, payment terms…).
        if let options = field.options, !options.isEmpty, options.count <= 12 {
            // Short choices (angles, sizes) sit in equal columns that reflow with the width; long ones wrap.
            let short = options.count <= 8 && options.allSatisfy { $0.count <= 12 }
            let build: ([(String, Bool, () -> Void)]) -> UIStackView = short ? { [unowned self] in self.equalGrid($0) } : { [unowned self] in self.choiceGrid($0) }
            let chips = build(options.map { option in
                (option, value == option, { [weak self] in
                    self?.card?.values[field.key] = option
                    self?.card?.edited.insert(field.key)
                    self?.card?.fromProfile.remove(field.key)
                    self?.renderCard()
                })
            })
            chips.translatesAutoresizingMaskIntoConstraints = false
            row.addSubview(chips)
            rows.append(chips)
        }
        NSLayoutConstraint.activate([
            line.topAnchor.constraint(equalTo: row.topAnchor, constant: 9),
            line.leadingAnchor.constraint(equalTo: row.leadingAnchor, constant: 12),
            line.trailingAnchor.constraint(equalTo: row.trailingAnchor, constant: -12),
        ])
        if rows.count > 1 {
            let chips = rows[1]
            NSLayoutConstraint.activate([
                chips.topAnchor.constraint(equalTo: line.bottomAnchor, constant: 6),
                chips.leadingAnchor.constraint(equalTo: row.leadingAnchor, constant: 10),
                chips.trailingAnchor.constraint(equalTo: row.trailingAnchor, constant: -10),
                chips.bottomAnchor.constraint(equalTo: row.bottomAnchor, constant: -6),
            ])
        } else {
            line.bottomAnchor.constraint(equalTo: row.bottomAnchor, constant: -9).isActive = true
        }
        row.handler = { [weak self] in
            if field.type == "image" || field.type == "images" {
                self?.choosePhoto(for: field.key)
                return
            }
            if field.type == "pdf" {
                self?.takeCopiedPDF(for: field.key)
                return
            }
            self?.beginEditing(field)
        }
        row.addTarget(row, action: #selector(ChipButton.tapped), for: .touchUpInside)
        return row
    }

    // MARK: The new look: header, picker, one-box editor, result

    private enum PickItem {
        case app(EzyApp, EzyPlan?)
        case shortcut(EzyShortcut)
    }

    /// The strip's start: the EZ badge, a title in the display font, and the balance.
    private func addHeader(_ title: String) {
        let badge = EzyLook.label("EZ", EzyLook.display(11), EzyLook.ink)
        badge.textAlignment = .center
        EzyLook.block(badge, radius: 14, fill: EzyLook.selected)
        badge.clipsToBounds = true
        badge.widthAnchor.constraint(equalToConstant: 28).isActive = true
        badge.heightAnchor.constraint(equalToConstant: 28).isActive = true
        stripStack.addArrangedSubview(badge)
        let name = EzyLook.label(title, EzyLook.display(14), dark && !showsCard ? .white : EzyLook.ink)
        name.lineBreakMode = .byTruncatingTail
        name.widthAnchor.constraint(lessThanOrEqualToConstant: 200).isActive = true
        stripStack.addArrangedSubview(name)
        if let pill = balancePill() { stripStack.addArrangedSubview(pill) }
    }

    private func balancePill() -> UIView? {
        guard let b = EzyShared.balance else { return nil }
        let pill = PadLabel()
        pill.text = b == 1 ? "1 credit" : "\(b) credits"
        pill.font = EzyLook.body(12, .bold)
        pill.textColor = EzyLook.ink
        EzyLook.block(pill, radius: 13, fill: EzyLook.raised)
        pill.clipsToBounds = true
        pill.heightAnchor.constraint(equalToConstant: 26).isActive = true
        return pill
    }

    private func pickAction(_ item: PickItem, details: String, command: String) {
        switch item {
        case let .shortcut(s):
            replaceCommand(with: s.value)
        case let .app(app, plan):
            if let plan { openCard(plan, text: command); return }
            if app.runnable == false {
                webOnlyApp = app
                webOnlyCopied = false
                refreshStrip(force: true)
            }
            else if app.id == "promptmaster-ai" {
                // PromptMaster can be opened without a planning round trip, including
                // against a deployment whose /command still omits this tool.
                let field = EzyField(key: "prompt", label: "Your words", type: "textarea", required: true)
                let nameOnly = ["promptmaster ai", "prompt master", "prompt master ai"].contains(command.lowercased())
                let words = nameOnly ? "" : details
                let form = EzyPlan(app: app, inputs: ["prompt": words], ready: !words.isEmpty, fields: [field])
                openCard(form, text: command)
            } else { prepare(app: app, text: details.isEmpty ? app.name : details) }
        }
    }

    /// A distinct symbol per kind of app, so results can be told apart at a glance.
    private static func symbol(for app: EzyApp) -> String {
        let text = (app.id + " " + app.name).lowercased()
        let table: [(String, String)] = [
            ("prompt", "wand.and.stars"), ("invoice", "doc.text"), ("quotation", "doc.text"), ("gst", "percent"),
            ("idea", "lightbulb"), ("validator", "lightbulb"), ("resume", "person.text.rectangle"), ("cv", "person.text.rectangle"),
            ("translat", "character.bubble"), ("mail", "envelope"), ("letter", "envelope"), ("caption", "text.bubble"),
            ("post", "text.bubble"), ("hashtag", "number"), ("chat", "bubble.left.and.bubble.right"), ("bot", "bubble.left.and.bubble.right"),
            ("ocr", "text.viewfinder"), ("extract", "text.viewfinder"), ("logo", "seal"), ("qr", "qrcode"), ("video", "film"),
            ("script", "film"), ("plan", "list.bullet.rectangle"), ("tracker", "chart.bar"), ("quiz", "questionmark.circle"),
            ("study", "book"), ("rephrase", "arrow.triangle.2.circlepath"), ("summar", "text.alignleft"), ("legal", "building.columns"),
        ]
        return table.first(where: { text.contains($0.0) })?.1 ?? "sparkles"
    }

    private func pickLook(_ item: PickItem) -> (name: String, detail: String, price: String, symbol: String, color: UIColor) {
        switch item {
        case let .shortcut(s):
            let preview = s.value.replacingOccurrences(of: "\n", with: " ")
            return ("/\(s.key)", String(preview.prefix(60)), "Shortcut", "text.quote", EzyLook.raised)
        case let .app(app, _):
            let web = app.runnable == false
            let symbol: String
            switch app.mode ?? "" {
            case _ where web: symbol = "safari"
            case "device": symbol = app.id.contains("pdf") ? "doc.richtext" : "photo"
            case "coach": symbol = "bubble.left.and.bubble.right"
            case "image", "images": symbol = app.id.contains("360") || app.id.contains("vision") ? "cube" : "paintbrush"
            default: symbol = Self.symbol(for: app)
            }
            let detail = web ? "Website only · Tap to copy link" : (app.description ?? "")
            return (app.name, detail, web ? "Website" : app.priceLabel, symbol, EzyLook.swatch(app.category ?? app.id))
        }
    }

    /// The boxes typed into one at a time (the keys stay below): which box, its value, Back and Next.
    private func typedFields(_ card: Card) -> [EzyField] {
        card.fields.filter { !["image", "images", "pdf"].contains($0.type ?? "") }
    }

    private func moveEditing(by step: Int) {
        guard let card, let key = editingKey else { return }
        let list = typedFields(card)
        guard let i = list.firstIndex(where: { $0.key == key }) else { return }
        let j = i + step
        guard j >= 0 else { return }
        guard j < list.count else { finishEditing(); return }
        editingKey = list[j].key
        page = list[j].type == "number" || list[j].type == "money" ? .numbers : .letters
        afterTyping()
    }

    private func renderEditor(_ card: Card, key: String) {
        let list = typedFields(card)
        guard let index = list.firstIndex(where: { $0.key == key }) else { return }
        let field = list[index]
        let value = card.values[key] ?? ""
        let ink = dark ? UIColor.white : EzyLook.ink

        // A direct way out: tap any bar to jump straight to that field, no paging through every one.
        let closeBtn = ChipButton(type: .system)
        closeBtn.setImage(UIImage(systemName: "list.bullet", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .bold)), for: .normal)
        closeBtn.tintColor = EzyLook.ink
        EzyLook.block(closeBtn, radius: 8, fill: EzyLook.surface)
        closeBtn.accessibilityLabel = "Back to all fields"
        closeBtn.handler = { [weak self] in self?.finishEditing() }
        closeBtn.addTarget(closeBtn, action: #selector(ChipButton.tapped), for: .touchUpInside)
        closeBtn.widthAnchor.constraint(equalToConstant: 32).isActive = true

        let caption = EzyLook.label(field.label.uppercased(), EzyLook.body(11, .bold), dark ? UIColor(white: 0.8, alpha: 1) : EzyLook.muted)
        caption.lineBreakMode = .byTruncatingTail
        let step = EzyLook.label("\(index + 1) of \(list.count)", EzyLook.body(12, .bold), ink)
        step.setContentHuggingPriority(.required, for: .horizontal)
        let back = blockButton("Back", fill: EzyLook.surface, text: EzyLook.ink, size: 13, shadow: 0) { [weak self] in self?.moveEditing(by: -1) }
        back.alpha = index == 0 ? 0.4 : 1
        let last = index == list.count - 1
        let next = blockButton(last ? "Done" : "Next", fill: EzyLook.selected, text: EzyLook.ink, size: 13, shadow: 0) { [weak self] in self?.moveEditing(by: 1) }
        for b in [back, next] { b.widthAnchor.constraint(equalToConstant: 58).isActive = true }
        let top = UIStackView(arrangedSubviews: [closeBtn, caption, step, back, next])
        top.axis = .horizontal
        top.spacing = 6
        top.alignment = .center

        let bars = UIStackView()
        bars.axis = .horizontal
        bars.spacing = 4
        bars.distribution = .fillEqually
        for (i, f) in list.prefix(10).enumerated() {
            let bar = ChipButton(type: .custom)
            let has = !(card.values[f.key] ?? "").isEmpty
            EzyLook.block(bar, radius: 3, fill: i == index ? EzyLook.tint : (has ? EzyLook.success : EzyLook.raised))
            // Jump straight to any field by tapping its bar, instead of stepping through every one.
            bar.handler = { [weak self] in self?.editingKey = f.key; self?.page = f.type == "number" || f.type == "money" ? .numbers : .letters; self?.afterTyping() }
            bar.addTarget(bar, action: #selector(ChipButton.tapped), for: .touchUpInside)
            bars.addArrangedSubview(bar)
        }

        let box = UIView()
        EzyLook.block(box, radius: 14, shadow: 3)
        let shownValue = value.isEmpty ? (field.placeholder ?? "") : value
        let big = EzyLook.label(shownValue + "▏", EzyLook.body(19, .semibold), value.isEmpty ? EzyLook.muted : EzyLook.ink)
        big.lineBreakMode = .byTruncatingHead
        let hint = EzyLook.label(field.help ?? (field.required ?? false ? "Needed" : "Optional"), EzyLook.body(12), EzyLook.muted)
        let inner = UIStackView(arrangedSubviews: [big, hint])
        inner.axis = .vertical
        inner.spacing = 0
        inner.translatesAutoresizingMaskIntoConstraints = false
        box.addSubview(inner)

        var chipItems: [(String, Bool, () -> Void)] = (field.options ?? []).map { option in
            (option, value == option, { [weak self] in
                self?.card?.values[key] = option
                self?.card?.edited.insert(key)
                self?.moveEditing(by: 1)
            })
        }
        if !value.isEmpty {
            chipItems.append(("Clear", false, { [weak self] in
                self?.card?.values[key] = ""
                self?.card?.edited.insert(key)
                self?.card?.fromProfile.remove(key)
                self?.afterTyping()
            }))
        }
        let chips = chipRow(chipItems)

        let views: [UIView] = chipItems.isEmpty ? [top, bars, box] : [top, bars, box, chips]
        let stack = UIStackView(arrangedSubviews: views)
        stack.axis = .vertical
        stack.spacing = 6
        stack.setCustomSpacing(8, after: bars)
        stack.translatesAutoresizingMaskIntoConstraints = false
        panel.addSubview(stack)
        NSLayoutConstraint.activate([
            top.heightAnchor.constraint(equalToConstant: 32),
            bars.heightAnchor.constraint(equalToConstant: 6),
            box.heightAnchor.constraint(equalToConstant: 54),
            inner.leadingAnchor.constraint(equalTo: box.leadingAnchor, constant: 12),
            inner.trailingAnchor.constraint(equalTo: box.trailingAnchor, constant: -12),
            inner.centerYAnchor.constraint(equalTo: box.centerYAnchor),
            stack.topAnchor.constraint(equalTo: panel.topAnchor, constant: 2),
            stack.leadingAnchor.constraint(equalTo: panel.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -4),
        ])
        if !chipItems.isEmpty { chips.heightAnchor.constraint(equalToConstant: 40).isActive = true }
        setPanel(chipItems.isEmpty ? 112 : 158)
    }

    // MARK: Files

    /// Keep the actual generated bytes, not a later (possibly unrelated) clipboard
    /// item. Release the temporary directory when the result and picker both close.
    private final class ExportFiles {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        private(set) var urls: [URL] = []

        init(_ items: [Data], name: String, type: String) throws {
            let fm = FileManager.default
            let clean = name.components(separatedBy: CharacterSet.alphanumerics.union(.whitespaces).inverted)
                .joined().trimmingCharacters(in: .whitespaces)
            let stem = clean.isEmpty ? "Ezyourlife" : String(clean.prefix(32))
            try fm.createDirectory(at: folder, withIntermediateDirectories: true)
            do {
                for (index, data) in items.enumerated() {
                    let ext: String
                    if type == "com.adobe.pdf" { ext = "pdf" }
                    else if type == "public.utf8-plain-text" { ext = "txt" }
                    else {
                        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
                              let imageType = CGImageSourceGetType(source),
                              let suffix = UTType(imageType as String)?.preferredFilenameExtension else {
                            throw EzyError.server("Unsupported image format.")
                        }
                        ext = suffix
                    }
                    let number = items.count > 1 ? "-\(index + 1)" : ""
                    let file = folder.appendingPathComponent(stem + number).appendingPathExtension(ext)
                    try data.write(to: file, options: [.atomic, .completeFileProtection])
                    urls.append(file)
                }
            } catch {
                try? fm.removeItem(at: folder)
                throw error
            }
        }

        deinit { try? FileManager.default.removeItem(at: folder) }
    }

    private var exporting: ExportFiles?
    private var lastText: (document: UUID, text: String, name: String)?

    private func exportText(_ text: String, name: String) {
        let files = try? ExportFiles([Data(text.utf8)], name: name, type: "public.utf8-plain-text")
        export(files, fallbackText: text)
    }

    /// The Files "Save" sheet on copies of the real bytes. If this app won't show it, fall back to the share
    /// sheet (which has Save to Files too); for text, copy it so nothing is lost.
    private func export(_ files: ExportFiles?, fallbackText: String? = nil) {
        guard let files, !files.urls.isEmpty else {
            if let fallbackText { UIPasteboard.general.string = fallbackText }
            exportStatus(fallbackText == nil ? "Couldn’t prepare the file. Free up some storage and try again." : "Couldn’t prepare the file, so the text was copied instead.")
            return
        }
        guard presentedViewController == nil, view.window != nil else { return }
        exporting = files
        let picker = UIDocumentPickerViewController(forExporting: files.urls, asCopy: true)
        picker.delegate = self
        present(picker, animated: true)
        if picker.presentingViewController == nil {
            let sheet = UIActivityViewController(activityItems: files.urls, applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY, width: 1, height: 1)
            sheet.completionWithItemsHandler = { [weak self] _, completed, _, _ in
                self?.exporting = nil
                if completed { self?.exportStatus("Saved") }
            }
            present(sheet, animated: true)
            if sheet.presentingViewController == nil {
                exporting = nil
                if let fallbackText { UIPasteboard.general.string = fallbackText }
                exportStatus(fallbackText == nil ? "This app doesn’t allow saving from a keyboard. Open EZYOURLIFE to find PDFs in Files." : "This app doesn’t allow saving from a keyboard, so the text was copied instead.")
            }
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        exporting = nil
        if !urls.isEmpty { exportStatus("Saved to Files") }
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        exporting = nil
    }

    private func exportStatus(_ message: String) {
        if outcome != nil { outcome?.exportMessage = message }
        else { notice = message }
        UIAccessibility.post(notification: .announcement, argument: message)
        refreshStrip(force: true)
    }

    /// Never insert a late result at a new cursor. Keep a text result available
    /// for explicit Copy or Save instead. Selection replacement belongs to Rephrase.
    private func deliver(_ text: String, named name: String, to draft: Draft) {
        let now = currentDraft()
        guard now.document == draft.document else { return }
        if !text.isEmpty { lastText = (draft.document, text, name) }
        guard now == draft, !now.selected else {
            hubDismissed = true
            notice = "Draft changed. Tap for result options."
            return
        }
        replaceCommand(with: text)
    }

    /// What a run made: a preview, how to paste it, and what it cost.
    private func renderOutcome() {
        cardView.subviews.forEach { $0.removeFromSuperview() }
        guard let outcome else { return }
        let tick = UIView()
        EzyLook.block(tick, radius: 14, fill: EzyLook.success)
        let mark = UIImageView(image: UIImage(systemName: "checkmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .black)))
        mark.tintColor = EzyLook.ink
        mark.translatesAutoresizingMaskIntoConstraints = false
        tick.addSubview(mark)
        let headline = EzyLook.label(outcome.headline, EzyLook.display(15), EzyLook.ink)
        let close = ChipButton(type: .system)
        close.setImage(UIImage(systemName: "xmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 16, weight: .bold)), for: .normal)
        close.tintColor = EzyLook.ink
        close.accessibilityLabel = "Close"
        close.handler = { [weak self] in self?.outcome = nil; self?.afterTyping() }
        close.addTarget(close, action: #selector(ChipButton.tapped), for: .touchUpInside)
        let top = UIStackView(arrangedSubviews: [tick, headline, close])
        top.axis = .horizontal
        top.spacing = 10
        top.alignment = .center

        let frame = UIView()
        EzyLook.block(frame, radius: 12, shadow: 4)
        let picture = UIImageView(image: outcome.preview)
        picture.contentMode = .scaleAspectFit
        picture.clipsToBounds = true
        picture.layer.cornerRadius = 10
        picture.translatesAutoresizingMaskIntoConstraints = false
        frame.addSubview(picture)

        let name = EzyLook.label(outcome.count > 1 ? "\(outcome.app.name) · \(outcome.count) pictures" : outcome.app.name, EzyLook.body(15, .bold), EzyLook.ink, lines: 2)
        let instruction: String
        if let message = outcome.exportMessage { instruction = message }
        else if outcome.pdfFile != nil { instruction = "Copied. Also kept for Files: open EZYOURLIFE once and it appears in On My iPhone › EZYOURLIFE." }
        else if outcome.files == nil { instruction = "Copied. File export unavailable. Check storage." }
        else { instruction = "Copied. Hold the message box and tap Paste, or save a copy." }
        let how = EzyLook.label(instruction, EzyLook.body(13), EzyLook.muted, lines: 5)
        var side: [UIView] = [name, how]
        if let b = EzyShared.balance {
            let pill = PadLabel()
            pill.text = outcome.charged.map { "\($0) used · \(b) left" } ?? "\(b) credits left"
            pill.font = EzyLook.body(12, .bold)
            pill.textColor = EzyLook.ink
            EzyLook.block(pill, radius: 12, fill: EzyLook.raised)
            pill.clipsToBounds = true
            pill.heightAnchor.constraint(equalToConstant: 24).isActive = true
            let wrap = UIStackView(arrangedSubviews: [pill, UIView()])
            wrap.axis = .horizontal
            side.append(wrap)
        }
        let info = UIStackView(arrangedSubviews: side)
        info.axis = .vertical
        info.spacing = 8
        let body = UIStackView(arrangedSubviews: [frame, info])
        body.axis = .horizontal
        body.spacing = 14
        body.alignment = .center

        let pdfFile = outcome.pdfFile
        let secondary = blockButton(pdfFile == nil ? "Done" : "Share PDF", fill: EzyLook.raised, text: .white, size: 15) { [weak self] in
            guard let self else { return }
            if let pdfFile {
                self.sharePDF(pdfFile)
            } else {
                self.outcome = nil
                self.afterTyping()
            }
        }

        let save = blockButton("Save to Files", fill: EzyLook.primary, text: .white, size: 15) { [weak self] in
            self?.export(outcome.files)
        }
        save.isEnabled = outcome.files != nil
        let done = UIStackView(arrangedSubviews: [save, secondary])
        done.spacing = 8
        done.distribution = .fillEqually
        for v in [top, body, done] as [UIView] {
            v.translatesAutoresizingMaskIntoConstraints = false
            cardView.addSubview(v)
        }
        NSLayoutConstraint.activate([
            tick.widthAnchor.constraint(equalToConstant: 28),
            tick.heightAnchor.constraint(equalToConstant: 28),
            mark.centerXAnchor.constraint(equalTo: tick.centerXAnchor),
            mark.centerYAnchor.constraint(equalTo: tick.centerYAnchor),
            close.widthAnchor.constraint(equalToConstant: 44),
            close.heightAnchor.constraint(equalToConstant: 44),
            top.topAnchor.constraint(equalTo: cardView.topAnchor),
            top.leadingAnchor.constraint(equalTo: cardView.leadingAnchor, constant: 6),
            top.trailingAnchor.constraint(equalTo: cardView.trailingAnchor),
            frame.widthAnchor.constraint(equalToConstant: 128),
            frame.heightAnchor.constraint(equalToConstant: 150),
            picture.topAnchor.constraint(equalTo: frame.topAnchor, constant: 4),
            picture.leadingAnchor.constraint(equalTo: frame.leadingAnchor, constant: 4),
            picture.trailingAnchor.constraint(equalTo: frame.trailingAnchor, constant: -4),
            picture.bottomAnchor.constraint(equalTo: frame.bottomAnchor, constant: -4),
            body.topAnchor.constraint(equalTo: top.bottomAnchor, constant: 14),
            body.leadingAnchor.constraint(equalTo: cardView.leadingAnchor, constant: 6),
            body.trailingAnchor.constraint(equalTo: cardView.trailingAnchor, constant: -6),
            done.leadingAnchor.constraint(equalTo: cardView.leadingAnchor, constant: 2),
            done.trailingAnchor.constraint(equalTo: cardView.trailingAnchor, constant: -5),
            done.bottomAnchor.constraint(equalTo: cardView.bottomAnchor, constant: -6),
            done.heightAnchor.constraint(equalToConstant: 48),
        ])
    }

    /// Opens the iPhone share sheet on the saved PDF: WhatsApp, Messages, Mail or "Save to Files" attach the real file.
    /// (A pasted PDF doesn't work in WhatsApp, and a keyboard can't attach files itself.)
    private func sharePDF(_ file: URL) {
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY, width: 1, height: 1)
        present(sheet, animated: true)
    }

    /// Shows the result panel for a picture, several pictures, or a PDF.
    private func showOutcome(_ app: EzyApp, data: [Data], type: String, charged: Int?) {
        let pdf = type == "com.adobe.pdf"
        var preview: UIImage?
        if let first = data.first {
            if pdf {
                preview = PDFDocument(data: first)?.page(at: 0)?.thumbnail(of: CGSize(width: 240, height: 320), for: .mediaBox)
            } else if let source = CGImageSourceCreateWithData(first as CFData, nil) {
                let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 400]
                if let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, opts as CFDictionary) { preview = UIImage(cgImage: cg) }
            }
        }
        let headline = pdf ? "Your PDF is ready" : (data.count > 1 ? "\(data.count) pictures ready" : "Your picture is ready")
        let saved = pdf ? data.first.flatMap { EzyClipboard.saveToFiles($0, name: app.name) } : nil
        let files = try? ExportFiles(data, name: app.name, type: type)
        outcome = Outcome(app: app, headline: headline, preview: preview, count: data.count, charged: charged, pdfFile: saved, files: files)
        notice = nil
    }

    // MARK: Small builders in the new look

    private func blockButton(_ title: String, fill: UIColor, text: UIColor, size: CGFloat, shadow: CGFloat = 3, action: @escaping () -> Void) -> ChipButton {
        let b = ChipButton(type: .system)
        b.setTitle(title, for: .normal)
        b.titleLabel?.font = EzyLook.body(size, .bold)
        b.titleLabel?.adjustsFontSizeToFitWidth = true
        b.titleLabel?.minimumScaleFactor = 0.8
        b.setTitleColor(text, for: .normal)
        EzyLook.block(b, radius: 12, shadow: shadow, fill: fill)
        b.contentEdgeInsets = UIEdgeInsets(top: 4, left: 10, bottom: 4, right: 10)
        b.handler = action
        b.addTarget(b, action: #selector(ChipButton.tapped), for: .touchUpInside)
        return b
    }

    private func chip(_ title: String, on: Bool, action: @escaping () -> Void) -> ChipButton {
        let b = ChipButton(type: .system)
        b.setTitle(title, for: .normal)
        b.titleLabel?.font = EzyLook.body(13, .semibold)
        b.setTitleColor(EzyLook.ink, for: .normal)
        EzyLook.block(b, radius: 17, fill: on ? EzyLook.selected : EzyLook.raised)
        if on { b.layer.borderColor = EzyLook.tint.cgColor; b.layer.borderWidth = 1.5 }
        b.contentEdgeInsets = UIEdgeInsets(top: 6, left: 12, bottom: 6, right: 12)
        b.heightAnchor.constraint(equalToConstant: 34).isActive = true
        b.accessibilityTraits = on ? [.button, .selected] : .button
        b.handler = action
        b.addTarget(b, action: #selector(ChipButton.tapped), for: .touchUpInside)
        return b
    }

    // Size each line from the real labels. Short options share a line. Long
    // translations get their own multiline button, never a cut-off last pill.
    private func choiceGrid(_ items: [(String, Bool, () -> Void)]) -> UIStackView {
        let grid = UIStackView()
        grid.axis = .vertical
        grid.spacing = 6
        let width = max(220, view.bounds.width - 56)
        var line = UIStackView()
        var used: CGFloat = 0
        for (title, selected, action) in items {
            let button = ChipButton(type: .system)
            let font = EzyLook.body(13, .semibold)
            let label = selected ? "✓ " + title : title
            button.setTitle(label, for: .normal)
            button.setTitleColor(selected ? EzyLook.ink : EzyLook.muted, for: .normal)
            button.titleLabel?.font = font
            button.titleLabel?.numberOfLines = 0
            button.titleLabel?.lineBreakMode = .byWordWrapping
            button.titleLabel?.textAlignment = .center
            button.accessibilityLabel = title
            button.accessibilityTraits = selected ? [.button, .selected] : .button
            button.contentEdgeInsets = UIEdgeInsets(top: 5, left: 8, bottom: 5, right: 8)
            EzyLook.block(button, radius: 10, fill: selected ? EzyLook.selected : EzyLook.raised)
            if selected { button.layer.borderColor = EzyLook.tint.cgColor; button.layer.borderWidth = 1.5 }
            let size = (label as NSString).boundingRect(with: CGSize(width: width - 20, height: .greatestFiniteMagnitude),
                                                       options: [.usesLineFragmentOrigin, .usesFontLeading],
                                                       attributes: [.font: font], context: nil)
            let needed = min(width, ceil(size.width) + 20)
            if used == 0 || used + 6 + needed > width {
                line = UIStackView()
                line.spacing = 6
                line.distribution = .fillProportionally
                grid.addArrangedSubview(line)
                used = 0
            }
            button.heightAnchor.constraint(greaterThanOrEqualToConstant: max(44, ceil(size.height) + 14)).isActive = true
            let minWidth = button.widthAnchor.constraint(greaterThanOrEqualToConstant: needed)
            minWidth.priority = .defaultHigh
            minWidth.isActive = true
            button.handler = action
            button.addTarget(button, action: #selector(ChipButton.tapped), for: .touchUpInside)
            line.addArrangedSubview(button)
            used += (used > 0 ? 6 : 0) + needed
        }
        return grid
    }

    /// Equal-width choices in complete rows: as many columns as fit (2–4), the last row padded so nothing stretches.
    private func equalGrid(_ items: [(String, Bool, () -> Void)]) -> UIStackView {
        let grid = UIStackView()
        grid.axis = .vertical
        grid.spacing = 6
        let width = max(220, view.bounds.width - 56)
        let large = traitCollection.preferredContentSizeCategory.isAccessibilityCategory
        let columns = large ? 2 : max(2, min(4, Int(width / 92)))
        var index = 0
        while index < items.count {
            let row = UIStackView()
            row.spacing = 6
            row.distribution = .fillEqually
            for column in 0..<columns {
                let at = index + column
                guard at < items.count else { row.addArrangedSubview(UIView()); continue }
                let (title, selected, action) = items[at]
                let b = ChipButton(type: .system)
                b.setTitle(title, for: .normal)
                if selected {
                    b.setImage(UIImage(systemName: "checkmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 11, weight: .bold)), for: .normal)
                    b.semanticContentAttribute = .forceRightToLeft
                    b.imageEdgeInsets = UIEdgeInsets(top: 0, left: 4, bottom: 0, right: -4)
                    b.tintColor = EzyLook.ink
                }
                b.titleLabel?.font = EzyLook.body(13, .semibold)
                b.titleLabel?.adjustsFontSizeToFitWidth = true
                b.titleLabel?.minimumScaleFactor = 0.75
                b.setTitleColor(selected ? EzyLook.ink : EzyLook.muted, for: .normal)
                EzyLook.block(b, radius: 10, fill: selected ? EzyLook.selected : EzyLook.raised)
                if selected { b.layer.borderColor = EzyLook.tint.cgColor; b.layer.borderWidth = 1.5 }
                b.accessibilityLabel = title
                b.accessibilityTraits = selected ? [.button, .selected] : .button
                b.heightAnchor.constraint(greaterThanOrEqualToConstant: 44).isActive = true
                b.handler = action
                b.addTarget(b, action: #selector(ChipButton.tapped), for: .touchUpInside)
                row.addArrangedSubview(b)
            }
            grid.addArrangedSubview(row)
            index += columns
        }
        return grid
    }

    private func chipRow(_ items: [(String, Bool, () -> Void)]) -> UIScrollView {
        let scroll = UIScrollView()
        scroll.showsHorizontalScrollIndicator = false
        let row = UIStackView(arrangedSubviews: items.map { chip($0.0, on: $0.1, action: $0.2) })
        row.axis = .horizontal
        row.spacing = 8
        row.alignment = .center
        row.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(row)
        NSLayoutConstraint.activate([
            row.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            row.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor),
            row.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor, constant: 2),
            row.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor, constant: -2),
            row.heightAnchor.constraint(equalTo: scroll.frameLayoutGuide.heightAnchor),
        ])
        return scroll
    }

    private func cardHeader(_ title: String, back: @escaping () -> Void) -> UIView {
        let arrow = ChipButton(type: .system)
        arrow.setImage(UIImage(systemName: "arrow.left", withConfiguration: UIImage.SymbolConfiguration(pointSize: 17, weight: .bold)), for: .normal)
        arrow.tintColor = EzyLook.ink
        arrow.accessibilityLabel = "Back"
        arrow.handler = back
        arrow.addTarget(arrow, action: #selector(ChipButton.tapped), for: .touchUpInside)
        arrow.widthAnchor.constraint(equalToConstant: 40).isActive = true
        let name = EzyLook.label(title, EzyLook.display(16), EzyLook.ink)
        name.lineBreakMode = .byTruncatingTail
        var views: [UIView] = [arrow, name]
        if let pill = balancePill() {
            pill.setContentHuggingPriority(.required, for: .horizontal)
            pill.setContentCompressionResistancePriority(.required, for: .horizontal)
            views.append(pill)
        }
        let row = UIStackView(arrangedSubviews: views)
        row.axis = .horizontal
        row.spacing = 6
        row.alignment = .center
        return row
    }

    private func progressRow(done: Int, of total: Int) -> UIView {
        let track = UIView()
        EzyLook.block(track, radius: 6, fill: EzyLook.surface)
        track.clipsToBounds = true
        let fill = UIView()
        fill.backgroundColor = EzyLook.primary
        fill.translatesAutoresizingMaskIntoConstraints = false
        track.addSubview(fill)
        let share = total == 0 ? 0 : CGFloat(done) / CGFloat(total)
        NSLayoutConstraint.activate([
            fill.topAnchor.constraint(equalTo: track.topAnchor),
            fill.bottomAnchor.constraint(equalTo: track.bottomAnchor),
            fill.leadingAnchor.constraint(equalTo: track.leadingAnchor),
            fill.widthAnchor.constraint(equalTo: track.widthAnchor, multiplier: max(share, 0.001)),
        ])
        let trackHeight = track.heightAnchor.constraint(equalToConstant: 6)
        trackHeight.priority = UILayoutPriority(999)
        trackHeight.isActive = true
        let label = EzyLook.label("\(done) of \(total) ready", EzyLook.body(13, .semibold), EzyLook.ink)
        label.setContentHuggingPriority(.required, for: .horizontal)
        let row = UIStackView(arrangedSubviews: [track, label])
        row.axis = .horizontal
        row.spacing = 10
        row.alignment = .center
        row.isHidden = total == 0
        return row
    }

    // MARK: Chips

    private enum ChipStyle { case primary, shortcut, app, plain, note }

    private func renderInstantCardStrip(_ ic: InstantCardState) {
        addChip("‹ Designs", style: .plain) { [weak self] in self?.leaveInstantCard(closeHub: false) }
        let themeColor = ic.card.themes.first(where: { $0.id == ic.theme })?.color ?? brand
        let badge = PadLabel()
        badge.text = ic.card.glyph
        badge.insets = .zero
        badge.font = .systemFont(ofSize: 16)
        badge.textAlignment = .center
        badge.backgroundColor = themeColor
        badge.layer.cornerRadius = 14
        badge.clipsToBounds = true
        badge.isAccessibilityElement = false
        badge.widthAnchor.constraint(equalToConstant: 28).isActive = true
        badge.heightAnchor.constraint(equalToConstant: 28).isActive = true
        stripStack.addArrangedSubview(badge)
        let nameLabel = EzyLook.label(ic.card.name, EzyLook.display(14), EzyLook.ink)
        nameLabel.lineBreakMode = .byTruncatingTail
        nameLabel.widthAnchor.constraint(lessThanOrEqualToConstant: 150).isActive = true
        stripStack.addArrangedSubview(nameLabel)
        if let pill = balancePill() { stripStack.addArrangedSubview(pill) }
        stripStack.addArrangedSubview(closeButton { [weak self] in self?.leaveInstantCard(closeHub: true) })
    }

    /// The design's form above the keys: theme swatches in their real colours, the details, then Publish.
    private func renderInstantForm(_ ic: InstantCardState) {
        let list = hubBody()
        list.addArrangedSubview(caption("THEME"))
        let swatches: [UIView] = ic.card.themes.map { theme -> UIView in
            let on = theme.id == ic.theme
            let b = ChipButton(type: .custom)
            EzyLook.block(b, radius: 10, fill: on ? EzyLook.selected : EzyLook.raised, border: on ? 1.5 : 0.5)
            if on { b.layer.borderColor = EzyLook.tint.cgColor }
            let dot = UIView()
            dot.backgroundColor = theme.color
            dot.layer.cornerRadius = 9
            dot.layer.borderWidth = 0.5
            dot.layer.borderColor = UIColor(white: 1, alpha: 0.35).cgColor
            dot.widthAnchor.constraint(equalToConstant: 18).isActive = true
            dot.heightAnchor.constraint(equalToConstant: 18).isActive = true
            let name = EzyLook.label(theme.label, EzyLook.body(13, on ? .bold : .medium), on ? EzyLook.ink : EzyLook.muted)
            var parts: [UIView] = [dot, name]
            if on {
                let tick = UIImageView(image: UIImage(systemName: "checkmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 11, weight: .bold)))
                tick.tintColor = EzyLook.tint
                parts.append(tick)
            }
            let row = UIStackView(arrangedSubviews: parts)
            row.spacing = 6
            row.alignment = .center
            row.isUserInteractionEnabled = false
            row.translatesAutoresizingMaskIntoConstraints = false
            b.addSubview(row)
            NSLayoutConstraint.activate([
                row.leadingAnchor.constraint(equalTo: b.leadingAnchor, constant: 10),
                row.trailingAnchor.constraint(equalTo: b.trailingAnchor, constant: -10),
                row.centerYAnchor.constraint(equalTo: b.centerYAnchor),
            ])
            b.accessibilityLabel = "\(theme.label) theme"
            b.accessibilityTraits = on ? [.button, .selected] : .button
            b.isEnabled = !ic.submitting
            let themeId = theme.id
            b.handler = { [weak self] in
                guard self?.instantCard?.theme != themeId else { return }
                self?.instantCard?.theme = themeId
                self?.instantCard?.generatedLink = nil
                self?.refreshStrip(force: true)
            }
            b.addTarget(b, action: #selector(ChipButton.tapped), for: .touchUpInside)
            return b
        }
        list.addArrangedSubview(strip(of: swatches))

        let senderName = ic.card.senderLabel.replacingOccurrences(of: ":", with: "")
        var rows: [(String, String, String, String)] = [("sender", "person", senderName, ic.sender)]
        if ic.card.hasRecipient { rows.append(("recipient", "gift", "For", ic.recipient)) }
        if ic.card.showsMessage { rows.append(("message", "text.bubble", "Message", ic.message)) }
        for (field, symbol, label, value) in rows {
            let row = itemRow(symbol: symbol, color: EzyLook.raised, name: label,
                              detail: value.isEmpty ? "Tap to add" : value.replacingOccurrences(of: "\n", with: " "),
                              price: ic.submitting ? "" : "Edit") { [weak self] in
                guard self?.instantCard?.submitting == false else { return }
                self?.editInstantField(field)
            }
            list.addArrangedSubview(row)
        }
        let photoDetail = ic.photo == nil ? "Optional · tap to add" : "Added · tap to change"
        let photoRow = itemRow(symbol: "photo", color: EzyLook.raised, name: "Photo",
                          detail: photoDetail, price: ic.submitting ? "" : "›") { [weak self] in
            guard self?.instantCard?.submitting == false else { return }
            self?.choosePhotoForInstantCard()
        }
        list.addArrangedSubview(photoRow)
        if ic.photo != nil, !ic.submitting {
            let remove = pill("Remove photo") { [weak self] in
                self?.instantCard?.photo = nil
                self?.instantCard?.generatedLink = nil
                self?.refreshStrip(force: true)
            }
            list.addArrangedSubview(remove)
        }
        if let error = ic.error {
            let e = note(error)
            e.textColor = EzyLook.coral
            list.addArrangedSubview(e)
        }
        let price = ic.price.map { " · \($0) credit\($0 == 1 ? "" : "s")" } ?? ""
        if ic.submitting {
            let busy = pill("Publishing…", primary: true) {}
            busy.isEnabled = false
            busy.alpha = 0.7
            list.addArrangedSubview(busy)
        } else if let link = ic.generatedLink {
            list.addArrangedSubview(note("Published. Your link: \(link)"))
            list.addArrangedSubview(actionRow([
                pill("Insert link", primary: true) { [weak self] in self?.insertInstantLink() },
                pill(ic.copied ? "Copied ✓" : "Copy link") { [weak self] in
                    UIPasteboard.general.string = link
                    Self.tapHaptic()
                    self?.instantCard?.copied = true
                    self?.refreshStrip(force: true)
                },
            ]))
        } else {
            let publish = pill("Publish link\(price)", primary: true) { [weak self] in self?.publishInstantCard() }
            publish.accessibilityHint = "Makes a page you can share. Charged once. Nothing is sent from here."
            list.addArrangedSubview(publish)
            list.addArrangedSubview(hint("Publishing makes a page you can share. You choose to insert or copy the link after; nothing is sent."))
        }
        setPanel(Self.hubHeight)
    }

    private func addStripSeparator() {
        let sep = UIView()
        sep.backgroundColor = dark ? UIColor(white: 0.5, alpha: 0.5) : UIColor(white: 0.75, alpha: 1)
        sep.translatesAutoresizingMaskIntoConstraints = false
        sep.widthAnchor.constraint(equalToConstant: 1).isActive = true
        sep.heightAnchor.constraint(equalToConstant: 20).isActive = true
        stripStack.addArrangedSubview(sep)
    }

    private func addChip(_ title: String, style: ChipStyle, icon: String? = nil, truncateHead: Bool = false, action: (() -> Void)? = nil) {
        let chip = ChipButton(type: .system)
        chip.setTitle(title, for: .normal)
        if let icon {
            chip.setImage(UIImage(systemName: icon, withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .semibold)), for: .normal)
            chip.imageEdgeInsets = UIEdgeInsets(top: 0, left: -2, bottom: 0, right: 2)
            chip.titleEdgeInsets = UIEdgeInsets(top: 0, left: 2, bottom: 0, right: -2)
        }
        chip.titleLabel?.font = .systemFont(ofSize: 15, weight: style == .primary ? .semibold : .regular)
        chip.titleLabel?.lineBreakMode = truncateHead ? .byTruncatingHead : .byTruncatingTail
        chip.contentEdgeInsets = UIEdgeInsets(top: 6, left: 12, bottom: 6, right: 12)
        chip.layer.cornerRadius = 12
        switch style {
        case .primary:
            chip.backgroundColor = brand
            chip.setTitleColor(.white, for: .normal)
        case .shortcut, .app, .plain:
            chip.backgroundColor = EzyLook.raised
            chip.setTitleColor(EzyLook.ink, for: .normal)
            chip.layer.borderWidth = style == .app ? 1 : 0.5
            chip.layer.borderColor = (style == .app ? brand : (dark ? UIColor.white.withAlphaComponent(0.12) : UIColor.black.withAlphaComponent(0.08))).cgColor
        case .note:
            chip.backgroundColor = .clear
            chip.setTitleColor(EzyLook.muted, for: .normal)
            chip.titleLabel?.font = .systemFont(ofSize: 13)
        }
        chip.widthAnchor.constraint(lessThanOrEqualToConstant: 280).isActive = true
        chip.handler = action
        chip.isUserInteractionEnabled = action != nil
        chip.addTarget(chip, action: #selector(ChipButton.tapped), for: .touchUpInside)
        stripStack.addArrangedSubview(chip)
    }
}

// MARK: - Small views

/// The deployed design tokens live in src/index.css under .ez-modern.
enum EzyLook {
    static func hex(_ v: UInt32) -> UIColor {
        UIColor(red: CGFloat((v >> 16) & 0xff) / 255, green: CGFloat((v >> 8) & 0xff) / 255, blue: CGFloat(v & 0xff) / 255, alpha: 1)
    }
    static let canvas = hex(0x0a0a0c), surface = hex(0x121216), raised = hex(0x1a1a20)
    static let ink = hex(0xf4f4f7), muted = hex(0xa3a3ae), border = hex(0x303038)
    static let primary = hex(0x7c3aed), tint = hex(0xa78bfa), selected = hex(0x33215a)
    static let success = hex(0x17664e), coral = hex(0xff947e)
    static func display(_ size: CGFloat) -> UIFont { .systemFont(ofSize: size, weight: .bold) }
    static func body(_ size: CGFloat, _ weight: UIFont.Weight = .regular) -> UIFont { .systemFont(ofSize: size, weight: weight) }

    static func block(_ v: UIView, radius: CGFloat = 14, shadow: CGFloat = 0, fill: UIColor = EzyLook.surface, border: CGFloat = 0.75) {
        v.backgroundColor = fill
        v.layer.cornerRadius = radius
        v.layer.borderWidth = border
        v.layer.borderColor = EzyLook.border.cgColor
        if shadow > 0 {
            v.layer.shadowColor = UIColor.black.cgColor
            v.layer.shadowOpacity = 0.20
            v.layer.shadowRadius = 5
            v.layer.shadowOffset = CGSize(width: 0, height: shadow / 2)
        }
    }

    static func label(_ text: String, _ font: UIFont, _ color: UIColor, lines: Int = 1) -> UILabel {
        let l = UILabel()
        l.text = text
        l.font = font
        l.textColor = color
        l.numberOfLines = lines
        return l
    }

    /// A steady colour per category (the same every time, unlike hashValue).
    static func swatch(_ key: String) -> UIColor {
        let list = [primary, hex(0x6638c7), hex(0x8b5cf6), hex(0x7643d6)]
        let n = key.unicodeScalars.reduce(0) { ($0 &* 31 &+ Int($1.value)) & 0xffff }
        return list[n % list.count]
    }
}

final class PadLabel: UILabel {
    var insets = UIEdgeInsets(top: 3, left: 10, bottom: 3, right: 10)
    override func drawText(in rect: CGRect) { super.drawText(in: rect.inset(by: insets)) }
    override var intrinsicContentSize: CGSize {
        let s = super.intrinsicContentSize
        return CGSize(width: s.width + insets.left + insets.right, height: s.height + insets.top + insets.bottom)
    }
}

/// The keys area. Handles multi-touch typing directly so rapid two-thumb overlap, finger
/// rollover onto an adjacent key, and spacebar cursor-trackpad scrubbing all work without
/// UIButton's sticky single-control tracking.
final class KeysStack: UIStackView {
    var onKeyDown: ((KeyButton) -> Void)?
    var onKeyUp: ((KeyButton) -> Void)?
    var onKeyCancel: ((KeyButton) -> Void)?
    var onSpaceTrackpadMove: ((Int) -> Void)?

    private struct ActiveTouch {
        var key: KeyButton
        var startX: CGFloat
        var lastTrackpadX: CGFloat
        var isTrackpad = false
        var serial = 0
    }
    private var touchSerial = 0
    private var activeTouches: [ObjectIdentifier: ActiveTouch] = [:]

    /// The stack takes the touches itself (except the globe's), so redrawing the keys mid-press
    /// can't strand a touch on a removed row.
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard !isHidden, isUserInteractionEnabled, alpha > 0.01 else { return nil }
        if let key = super.hitTest(point, with: event) as? KeyButton, key.keyValue == "🌐" { return key }
        return self.point(inside: point, with: event) ? self : nil
    }

    /// Like Apple's keyboard, a second finger landing types the key still held by the first,
    /// so fast two-thumb typing keeps the order the keys were pressed in. Delete and a
    /// cursor scrub are left alone.
    private func commitHeldKeys() {
        for (id, state) in activeTouches where !state.isTrackpad && state.key.keyValue != "⌫" && state.key.keyValue != "⇧" {
            activeTouches.removeValue(forKey: id)
            onKeyUp?(state.key)
        }
    }

    private func startCursorSlide(_ state: inout ActiveTouch) {
        state.isTrackpad = true
        state.key.setTitle("←  cursor  →", for: .normal)
    }

    private func isCharacter(_ key: KeyButton) -> Bool {
        key.keyValue.count == 1 && key.keyValue != "⌫" && key.keyValue != "⇧"
    }

    private func nearestKey(at point: CGPoint, strictBounds: Bool = false) -> KeyButton? {
        var best: (KeyButton, CGFloat)?
        func visit(_ view: UIView) {
            for sub in view.subviews where !sub.isHidden {
                if let key = sub as? KeyButton {
                    if key.keyValue == "🌐" { continue }
                    let frame = key.convert(key.bounds, to: self)
                    if strictBounds && !frame.contains(point) { continue }
                    let dx = max(frame.minX - point.x, 0, point.x - frame.maxX)
                    let dy = max(frame.minY - point.y, 0, point.y - frame.maxY)
                    let d = dx * dx + dy * dy
                    if best == nil || d < best!.1 { best = (key, d) }
                } else {
                    visit(sub)
                }
            }
        }
        visit(self)
        return best?.0
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            let pt = touch.location(in: self)
            commitHeldKeys()
            layoutIfNeeded() // the commit may have switched pages: the new keys need their frames
            guard let key = nearestKey(at: pt) else { continue }
            let id = ObjectIdentifier(touch)
            touchSerial += 1
            let serial = touchSerial
            activeTouches[id] = ActiveTouch(key: key, startX: pt.x, lastTrackpadX: pt.x, serial: serial)
            onKeyDown?(key)
            if key.keyValue == "space" {
                // Holding the spacebar turns it into the cursor slider, as on the iPhone keyboard.
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in
                    guard let self, var state = self.activeTouches[id], state.serial == serial, !state.isTrackpad else { return }
                    self.startCursorSlide(&state)
                    self.activeTouches[id] = state
                }
            }
        }
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            let id = ObjectIdentifier(touch)
            guard var state = activeTouches[id] else { continue }
            let pt = touch.location(in: self)

            // Spacebar cursor slider: after a hold, or a sideways drag of more than 10pt.
            if state.key.keyValue == "space" {
                if !state.isTrackpad {
                    if abs(pt.x - state.startX) > 10 { startCursorSlide(&state) }
                    state.lastTrackpadX = pt.x // slide from where the finger is now
                    activeTouches[id] = state
                }
                if state.isTrackpad {
                    let step: CGFloat = 9
                    let delta = pt.x - state.lastTrackpadX
                    let chars = Int(delta / step)
                    if chars != 0 {
                        state.lastTrackpadX += CGFloat(chars) * step
                        onSpaceTrackpadMove?(chars)
                    }
                    activeTouches[id] = state
                    continue
                }
            }

            // Finger rollover: if a finger slides onto a different regular key, transfer the highlight.
            if isCharacter(state.key),
               let next = nearestKey(at: pt, strictBounds: true), next !== state.key, isCharacter(next) {
                onKeyCancel?(state.key)
                state.key = next
                activeTouches[id] = state
                onKeyDown?(next)
            }
        }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            let id = ObjectIdentifier(touch)
            guard let state = activeTouches.removeValue(forKey: id) else { continue }
            if state.isTrackpad {
                state.key.setTitle("space", for: .normal)
                onKeyCancel?(state.key)
            } else {
                onKeyUp?(state.key)
            }
        }
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            let id = ObjectIdentifier(touch)
            guard let state = activeTouches.removeValue(forKey: id) else { continue }
            if state.isTrackpad { state.key.setTitle("space", for: .normal) }
            onKeyCancel?(state.key)
        }
    }
}

final class KeyButton: UIButton {
    var keyValue = ""
    var baseColor: UIColor = .white
    var pressedColor: UIColor = .lightGray

    // Without this, Core Animation has to re-derive the shadow's shape from the layer's own
    // pixels every time it redraws -- which happens on every tap, since tapping recolors the
    // key. A fixed shadowPath makes that a cheap, cached GPU composite instead, which is most
    // of why the keys now feel snappier under fast typing.
    override func layoutSubviews() {
        super.layoutSubviews()
        if bounds.width > 0, layer.shadowPath?.boundingBox.size != bounds.size {
            layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: layer.cornerRadius).cgPath
        }
    }

    // Apple's own keyboard keys are tappable well past their drawn edges -- the gaps between
    // keys still belong to whichever key is closest. Without this, a tap that lands in the gap
    // (easiest to do at the row edges and corners: "a", shift, backspace, "p") hits nothing.
    override func point(inside point: CGPoint, with event: UIEvent?) -> Bool {
        bounds.insetBy(dx: -5, dy: -6).contains(point)
    }
}

final class ChipButton: UIButton {
    var handler: (() -> Void)?
    override var isHighlighted: Bool {
        didSet {
            guard isHighlighted != oldValue else { return }
            UIView.animate(withDuration: isHighlighted ? 0.06 : 0.16, delay: 0, usingSpringWithDamping: 0.85, initialSpringVelocity: 0.3,
                           options: [.allowUserInteraction, .beginFromCurrentState], animations: {
                self.transform = self.isHighlighted ? CGAffineTransform(scaleX: 0.96, y: 0.96) : .identity
                self.alpha = self.isHighlighted ? 0.82 : 1.0
            })
        }
    }
    @objc func tapped() {
        UIDevice.current.playInputClick()
        handler?()
    }

    // Without an explicit shadowPath, Core Animation re-rasterizes each chip's shadow shape on
    // every layout pass. The "/" picker rebuilds its whole row of chips on every keystroke, so this
    // one is worth caching the same way KeyButton already does for the keys themselves.
    override func layoutSubviews() {
        super.layoutSubviews()
        if bounds.width > 0, layer.shadowPath?.boundingBox.size != bounds.size {
            layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: layer.cornerRadius).cgPath
        }
    }
}

/// Lets the keys make the standard keyboard click (when Keyboard Clicks is on in Settings).
final class KeyboardInputView: UIInputView, UIInputViewAudioFeedback {
    var enableInputClicksWhenVisible: Bool { true }
}

// MARK: - Photo tools that run on the phone

/*
 * The website's photo tools (resize, file size in KB, exam and passport photos, signatures, crops, blurs,
 * background removal, metadata…) run here, on the phone, from a copied photo. Nothing is uploaded; the
 * server only charges the website price (POST /v1/apps/{id}/charge). Boxes for each tool come from
 * supabase/functions/_shared/nativeApis.ts (DEVICE_APPS). Images are kept small enough for a keyboard's
 * memory limit (about 2400 px at most).
 */
enum EzyPhotoOutput {
    case image(Data, type: String)
    /// Several files at once (exam photo sets, grids, pages): copied together, pasted together.
    case images([Data], type: String)
    case text(String)
}

enum EzyPhotoError: LocalizedError {
    case noPhoto, failed(String)
    var errorDescription: String? {
        switch self {
        case .noPhoto: return "Copy a photo first (Photos › Share › Copy), then tap the photo box."
        case .failed(let why): return why
        }
    }
}

enum EzyPhoto {
    private static let context = CIContext(options: [.cacheIntermediates: false])

    /// Fixed sizes: (width, height, unit, fit without cropping, file size range in KB).
    private static let presets: [String: (Double, Double, String, Bool, ClosedRange<Double>?)] = [
        "resize-image-3.5x4.5": (3.5, 4.5, "cm", false, nil),
        "resize-600x600": (600, 600, "px", false, nil),
        "resize-a4": (21, 29.7, "cm150", true, nil),
        "resize-sign-6x2": (6, 2, "cm", true, nil),
        "resize-signature-50x20": (50, 20, "mm", true, nil),
        "resize-35x45mm": (35, 45, "mm", false, nil),
        "resize-2x2-inch": (2, 2, "inch", false, nil),
        "resize-3x4-inch": (3, 4, "inch", false, nil),
        "resize-4x6-inch": (4, 6, "inch", false, nil),
        "ssc-photo-resize": (3.5, 4.5, "cm", false, 20...50),
        "pan-card-resize": (2.5, 3.5, "cm", false, 10...50),
        "upsc-photo-resize": (3.5, 4.5, "cm", false, 20...300),
        "psc-photo-resize": (3.5, 4.5, "cm", false, 20...100),
        "whatsapp-dp": (500, 500, "px", true, nil),
        "instagram-resize": (1080, 1080, "px", true, nil),
        "youtube-banner": (2560, 1440, "px", false, nil),
    ]

    static func run(_ id: String, values: [String: String]) async throws -> EzyPhotoOutput {
        try await Task.detached(priority: .userInitiated) { try work(id, values) }.value
    }

    private static func work(_ id: String, _ v: [String: String]) throws -> EzyPhotoOutput {
        switch id {
        case "generate-signature":
            return try signature(v["name"] ?? "")
        case "view-metadata", "check-dpi":
            return .text(try metadata(v, detailed: id == "view-metadata"))
        case "edit-metadata":
            return try editMetadata(v)
        case "nta-photo-signature", "sbi-clerk-photo-signature", "gate-photo-signature", "oci-photo-signature":
            return try examSet(id, v)
        case "bulk-image-resizer":
            return try bulkResize(v)
        case "pdf-chart-image-extractor":
            return try pdfPages(v)
        case "remove-metadata":
            return try stripMetadata(v)
        case "pdf-to-text", "pdf-to-jpg", "rotate-pdf", "split-pdf", "merge-pdf":
            return try pdfTool(id, v)
        default:
            break
        }
        let input = try photo(v)

        if let p = presets[id] {
            var kbRange = p.4
            if let custom = v["kb"], let r = range(custom) { kbRange = r }
            let dpi: Double = p.2 == "cm150" ? 150 : 300
            let size = pixels(p.0, p.1, p.2 == "cm150" ? "cm" : p.2, dpi: dpi)
            let out = p.3 ? fit(input, size, blurredBackground: p.2 == "px") : fill(input, size, faceAware: id.contains("photo") || id.hasPrefix("resize-") && !id.contains("sign"))
            return .image(try jpeg(out, dpi: dpi, kb: kbRange), type: "public.jpeg")
        }

        switch id {
        case "passport-photo-maker":
            return .image(try jpeg(fill(input, pixels(35, 45, "mm", dpi: 300), faceAware: true), dpi: 300, kb: nil), type: "public.jpeg")
        case "resize-image-pixel", "resize-image-cm", "resize-image-mm", "resize-image-inch", "resize-signature":
            let unit = v["unit"] ?? (id == "resize-image-pixel" ? "px" : id == "resize-image-mm" ? "mm" : id == "resize-image-inch" ? "inch" : "cm")
            let w = Double(v["width"] ?? "") ?? 0, h = Double(v["height"] ?? "") ?? 0
            guard w > 0, h > 0 else { throw EzyPhotoError.failed("Add the width and height.") }
            let size = pixels(w, h, unit, dpi: 300)
            guard size.width <= 4000, size.height <= 4000 else { throw EzyPhotoError.failed("That size is too big for the keyboard. Use the website for very large sizes.") }
            let out = id == "resize-signature" ? fit(input, size, blurredBackground: false) : fill(input, size, faceAware: false)
            return .image(try jpeg(out, dpi: 300, kb: nil), type: "public.jpeg")
        case "reduce-image-size-kb", "increase-image-size-kb":
            let target = Double(v["kb"] ?? "") ?? 50
            let r: ClosedRange<Double> = id == "reduce-image-size-kb" ? max(1, target * 0.85)...target : target...(target * 1.15)
            return .image(try jpeg(input, dpi: nil, kb: r), type: "public.jpeg")
        case "rotate-image":
            let a = v["angle"] ?? "90° right"
            let o: CGImagePropertyOrientation = a.hasPrefix("180") ? .down : a.contains("left") ? .left : .right
            return .image(try jpeg(input.oriented(o), dpi: nil, kb: nil), type: "public.jpeg")
        case "flip-image":
            let o: CGImagePropertyOrientation = (v["direction"] ?? "").hasPrefix("Top") ? .downMirrored : .upMirrored
            return .image(try jpeg(input.oriented(o), dpi: nil, kb: nil), type: "public.jpeg")
        case "grayscale-image":
            return .image(try jpeg(input.applyingFilter("CIPhotoEffectMono"), dpi: nil, kb: nil), type: "public.jpeg")
        case "black-white":
            let gray = input.applyingFilter("CIColorControls", parameters: [kCIInputSaturationKey: 0, kCIInputContrastKey: 1.6])
            return .image(try jpeg(gray.applyingFilter("CIColorThreshold", parameters: ["inputThreshold": 0.55]), dpi: nil, kb: nil), type: "public.jpeg")
        case "blur-image":
            let r: Double = (v["strength"] ?? "") == "Light" ? 4 : (v["strength"] ?? "") == "Strong" ? 22 : 10
            return .image(try jpeg(input.clampedToExtent().applyingGaussianBlur(sigma: r).cropped(to: input.extent), dpi: nil, kb: nil), type: "public.jpeg")
        case "motion-blur":
            let out = input.clampedToExtent().applyingFilter("CIMotionBlur", parameters: [kCIInputRadiusKey: 20, kCIInputAngleKey: 0]).cropped(to: input.extent)
            return .image(try jpeg(out, dpi: nil, kb: nil), type: "public.jpeg")
        case "pixelate-image":
            return .image(try jpeg(pixelate(input, blocks: 60), dpi: nil, kb: nil), type: "public.jpeg")
        case "picture-pixel-art":
            let art = pixelate(input, blocks: 48).applyingFilter("CIColorPosterize", parameters: ["inputLevels": 6])
            return .image(try png(art), type: "public.png")
        case "beautify-image":
            return .image(try jpeg(autoAdjust(input), dpi: nil, kb: nil), type: "public.jpeg")
        case "ai-photo-enhancer", "increase-image-quality", "unblur-image":
            return .image(try jpeg(sharpen(autoAdjust(input), amount: id == "unblur-image" ? 1.1 : 0.6), dpi: nil, kb: nil), type: "public.jpeg")
        case "super-resolution", "upscale-image-ai":
            let scale = min(2, 3200 / max(input.extent.width, input.extent.height))
            let up = input.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: scale, kCIInputAspectRatioKey: 1])
            return .image(try jpeg(sharpen(up, amount: 0.5), dpi: nil, kb: nil), type: "public.jpeg")
        case "square-crop":
            let side = min(input.extent.width, input.extent.height)
            return .image(try jpeg(fill(input, CGSize(width: side, height: side), faceAware: false), dpi: nil, kb: nil), type: "public.jpeg")
        case "circle-crop":
            let side = min(input.extent.width, input.extent.height)
            let square = fill(input, CGSize(width: side, height: side), faceAware: false)
            let mask = CIFilter(name: "CIRadialGradient", parameters: [
                "inputCenter": CIVector(x: side / 2, y: side / 2), "inputRadius0": side / 2 - 1, "inputRadius1": side / 2,
                "inputColor0": CIColor.white, "inputColor1": CIColor(red: 0, green: 0, blue: 0, alpha: 0),
            ])!.outputImage!.cropped(to: square.extent)
            let clear = CIImage(color: .clear).cropped(to: square.extent)
            return .image(try png(square.applyingFilter("CIBlendWithAlphaMask", parameters: [kCIInputBackgroundImageKey: clear, kCIInputMaskImageKey: mask])), type: "public.png")
        case "zoom-out-image":
            let side = max(input.extent.width, input.extent.height)
            return .image(try jpeg(fit(input, CGSize(width: side, height: side), blurredBackground: true), dpi: nil, kb: nil), type: "public.jpeg")
        case "remove-background":
            guard let mask = try subjectMask(input) else { throw EzyPhotoError.failed("Couldn't find a person or object to keep.") }
            let clear = CIImage(color: .clear).cropped(to: input.extent)
            return .image(try png(input.applyingFilter("CIBlendWithMask", parameters: [kCIInputBackgroundImageKey: clear, kCIInputMaskImageKey: mask])), type: "public.png")
        case "blur-background":
            guard let mask = try subjectMask(input) else { throw EzyPhotoError.failed("Couldn't find a person or object to keep sharp.") }
            let blurred = input.clampedToExtent().applyingGaussianBlur(sigma: 14).cropped(to: input.extent)
            return .image(try jpeg(input.applyingFilter("CIBlendWithMask", parameters: [kCIInputBackgroundImageKey: blurred, kCIInputMaskImageKey: mask]), dpi: nil, kb: nil), type: "public.jpeg")
        case "blur-face", "pixelate-face", "censor-photo":
            let faces = try faceRects(input)
            guard !faces.isEmpty else { throw EzyPhotoError.failed("No face found in this photo.") }
            var out = input
            for r in faces {
                let box = r.insetBy(dx: -r.width * 0.15, dy: -r.height * 0.2).intersection(input.extent)
                let patch: CIImage
                switch id {
                case "blur-face": patch = input.clampedToExtent().applyingGaussianBlur(sigma: max(8, box.width / 10)).cropped(to: box)
                case "pixelate-face": patch = input.applyingFilter("CIPixellate", parameters: [kCIInputScaleKey: max(8, box.width / 10), kCIInputCenterKey: CIVector(x: box.midX, y: box.midY)]).cropped(to: box)
                default:
                    let bar = CGRect(x: box.minX, y: box.minY + box.height * 0.45, width: box.width, height: box.height * 0.22)
                    patch = CIImage(color: .black).cropped(to: bar)
                }
                out = patch.composited(over: out)
            }
            return .image(try jpeg(out, dpi: nil, kb: nil), type: "public.jpeg")
        case "watermark-images", "add-text-image", "add-name-dob-photo":
            return .image(try overlay(id, input, v), type: "public.jpeg")
        case "convert-dpi":
            let dpi = Double(v["dpi"] ?? "") ?? 300
            return .image(try jpeg(input, dpi: dpi, kb: nil), type: "public.jpeg")
        case "image-color-picker":
            return .text(try colours(input))
        case "merge-photo-signature", "join-images", "add-logo-image":
            return .image(try twoPictures(id, input, try photo(v, "photo2"), v), type: "public.jpeg")
        case "us-visa-photo", "india-evisa-photo":
            let kb: ClosedRange<Double> = id == "us-visa-photo" ? 20...235 : 12...1000
            return .image(try jpeg(fill(input, CGSize(width: 600, height: 600), faceAware: true), dpi: 300, kb: kb), type: "public.jpeg")
        case "ai-id-photo-generator":
            var base = input
            if let mask = try subjectMask(input) {
                let white = CIImage(color: .white).cropped(to: input.extent)
                base = input.applyingFilter("CIBlendWithMask", parameters: [kCIInputBackgroundImageKey: white, kCIInputMaskImageKey: mask])
            }
            let choice = v["size"] ?? ""
            let size = choice.hasPrefix("Passport") ? pixels(35, 45, "mm", dpi: 300) : CGSize(width: 600, height: 600)
            return .image(try jpeg(fill(autoAdjust(base), size, faceAware: true), dpi: 300, kb: nil), type: "public.jpeg")
        case "ai-face-generator", "retouch-image":
            let soft = smoothSkin(autoAdjust(input), amount: id == "retouch-image" ? 0.3 : 0.2)
            return .image(try jpeg(sharpen(soft, amount: 0.4), dpi: nil, kb: nil), type: "public.jpeg")
        case "blemish-remover":
            return .image(try jpeg(smoothSkin(input, amount: 0.5), dpi: nil, kb: nil), type: "public.jpeg")
        case "unblur-face":
            return .image(try jpeg(sharpen(autoAdjust(input), amount: 1.3), dpi: nil, kb: nil), type: "public.jpeg")
        case "remove-object-photo":
            return try work("remove-background", v)
        case "freehand-crop":
            let shape = v["shape"] ?? ""
            let r: CGFloat = shape.contains("4:5") ? 0.8 : shape.contains("3:4") ? 0.75 : shape.contains("9:16") ? 9.0 / 16 : shape.contains("16:9") ? 16.0 / 9 : 1
            let e = input.extent
            let size = e.width / e.height > r ? CGSize(width: (e.height * r).rounded(), height: e.height) : CGSize(width: e.width, height: (e.width / r).rounded())
            return .image(try jpeg(fill(input, size, faceAware: true), dpi: nil, kb: nil), type: "public.jpeg")
        case "split-image":
            let p = v["pieces"] ?? ""
            let (cols, rows) = p.hasPrefix("2 side") ? (2, 1) : p.hasPrefix("2 top") ? (1, 2) : p.hasPrefix("4") ? (2, 2) : (3, 1)
            return .images(try tiles(input, cols: cols, rows: rows, tile: nil).map { try jpeg($0, dpi: nil, kb: nil) }, type: "public.jpeg")
        case "instagram-grid":
            let rows = (v["grid"] ?? "").hasSuffix("1") ? 1 : (v["grid"] ?? "").hasSuffix("2") ? 2 : 3
            // Instagram shows the newest post first, so the last piece goes up first.
            let pieces = try tiles(input, cols: 3, rows: rows, tile: CGSize(width: 1080, height: 1440)).reversed()
            return .images(try pieces.map { try jpeg($0, dpi: nil, kb: nil) }, type: "public.jpeg")
        case "heic-to-jpg", "webp-to-jpg", "png-to-jpg":
            return .image(try jpeg(input, dpi: nil, kb: nil), type: "public.jpeg")
        case "jpg-to-pdf":
            return .image(try imagePDF(input, a4: (v["pageSize"] ?? "A4") == "A4"), type: "com.adobe.pdf")
        default:
            throw EzyPhotoError.failed("This tool isn't on the keyboard yet. Open it on ezyourlife.com.")
        }
    }

    // MARK: Sets of pictures

    /// Exam forms: every picture the form asks for, each in its size and KB limit, in upload order.
    private static func examSet(_ id: String, _ v: [String: String]) throws -> EzyPhotoOutput {
        typealias Spec = (key: String, w: CGFloat, h: CGFloat, kb: ClosedRange<Double>, ink: Bool)
        let specs: [Spec]
        switch id {
        case "nta-photo-signature": specs = [("photo", 350, 450, 12...190, false), ("signature", 300, 100, 12...48, true)]
        case "sbi-clerk-photo-signature": specs = [("photo", 200, 230, 22...48, false), ("signature", 140, 60, 11...19, true),
                                                   ("thumb", 240, 240, 22...48, true), ("declaration", 800, 400, 52...98, true)]
        case "gate-photo-signature": specs = [("photo", 413, 531, 8...550, false), ("signature", 480, 150, 5...280, true)]
        default: specs = [("photo", 600, 600, 12...190, false), ("signature", 600, 200, 5...190, true)]
        }
        var out: [Data] = []
        for s in specs {
            guard v[s.key] != nil else {
                if s.key == "photo" || s.key == "signature" { throw EzyPhotoError.failed("Pick the \(s.key) too.") }
                continue
            }
            let image = try photo(v, s.key)
            let size = CGSize(width: s.w, height: s.h)
            let picture = s.ink ? fit(ink(image), size, blurredBackground: false) : fill(autoAdjust(image), size, faceAware: true)
            out.append(try jpeg(picture, dpi: 200, kb: s.kb))
        }
        return .images(out, type: "public.jpeg")
    }

    /// Signatures and thumb prints: grey, high contrast, paper turned white.
    private static func ink(_ image: CIImage) -> CIImage {
        image.applyingFilter("CIColorControls", parameters: [kCIInputSaturationKey: 0, kCIInputContrastKey: 1.8, kCIInputBrightnessKey: 0.12])
            .cropped(to: image.extent)
    }

    /// Softens skin by mixing in a blurred copy.
    private static func smoothSkin(_ image: CIImage, amount: Double) -> CIImage {
        let soft = image.applyingFilter("CINoiseReduction", parameters: ["inputNoiseLevel": 0.05, "inputSharpness": 0.2])
            .clampedToExtent().applyingGaussianBlur(sigma: max(2, image.extent.width / 400)).cropped(to: image.extent)
        return soft.applyingFilter("CIDissolveTransition", parameters: [kCIInputTargetImageKey: image, kCIInputTimeKey: 1 - amount])
            .cropped(to: image.extent)
    }

    /// Cuts a picture into a grid, read left to right, top to bottom.
    private static func tiles(_ image: CIImage, cols: Int, rows: Int, tile: CGSize?) throws -> [CIImage] {
        let whole = tile.map { CGSize(width: $0.width * CGFloat(cols), height: $0.height * CGFloat(rows)) }
        let source = whole.map { fill(image, $0, faceAware: false) } ?? image
        let e = source.extent
        let w = (e.width / CGFloat(cols)).rounded(.down), h = (e.height / CGFloat(rows)).rounded(.down)
        var out: [CIImage] = []
        for r in 0..<rows {
            for c in 0..<cols {
                let rect = CGRect(x: e.minX + CGFloat(c) * w, y: e.maxY - CGFloat(r + 1) * h, width: w, height: h)
                out.append(source.cropped(to: rect).transformed(by: CGAffineTransform(translationX: -rect.minX, y: -rect.minY)))
            }
        }
        return out
    }

    private static func bulkResize(_ v: [String: String]) throws -> EzyPhotoOutput {
        let links = (v["photos"] ?? "").split(separator: "\n").map(String.init).prefix(10)
        guard !links.isEmpty else { throw EzyPhotoError.noPhoto }
        let longest = CGFloat(Double(v["size"] ?? "") ?? 1080)
        var out: [Data] = []
        for link in links {
            guard let image = try? photo(["photo": link]) else { continue }
            let scale = min(1, longest / max(image.extent.width, image.extent.height))
            let resized = image.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: scale, kCIInputAspectRatioKey: 1])
            out.append(try jpeg(resized, dpi: nil, kb: nil))
        }
        guard !out.isEmpty else { throw EzyPhotoError.noPhoto }
        return .images(out, type: "public.jpeg")
    }

    private static func pdfPages(_ v: [String: String]) throws -> EzyPhotoOutput {
        let doc = try pdf(v)
        guard doc.pageCount > 0 else { throw EzyPhotoError.failed("This PDF has no pages.") }
        let asked = (v["pages"] ?? "").trimmingCharacters(in: .whitespaces)
        let pages = Array((asked.isEmpty ? Array(0..<doc.pageCount) : pageList(asked, count: doc.pageCount)).prefix(10))
        guard !pages.isEmpty else { throw EzyPhotoError.failed("Name the pages, like 1-5. This PDF has \(doc.pageCount) pages.") }
        var out: [Data] = []
        for i in pages {
            guard let page = doc.page(at: i) else { continue }
            let box = page.bounds(for: .mediaBox)
            let scale = min(1800 / max(box.width, box.height), 3)
            if let data = page.thumbnail(of: CGSize(width: box.width * scale, height: box.height * scale), for: .mediaBox).jpegData(compressionQuality: 0.85) {
                out.append(data)
            }
        }
        return .images(out, type: "public.jpeg")
    }

    // MARK: Two pictures

    private static func scaled(_ image: CIImage, by k: CGFloat) -> CIImage {
        image.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: k, kCIInputAspectRatioKey: 1])
    }

    private static func twoPictures(_ id: String, _ a: CIImage, _ b: CIImage, _ v: [String: String]) throws -> Data {
        let white = CIImage(color: .white)
        switch id {
        case "add-logo-image":
            let side = min(a.extent.width, a.extent.height)
            let logo = scaled(b, by: side * 0.2 / max(b.extent.width, b.extent.height))
            let pad = side * 0.03
            let c = v["corner"] ?? "Bottom right"
            let x = c.hasSuffix("left") ? pad : a.extent.width - logo.extent.width - pad
            let y = c.hasPrefix("Top") ? a.extent.height - logo.extent.height - pad : pad
            let placed = logo.transformed(by: CGAffineTransform(translationX: x - logo.extent.minX, y: y - logo.extent.minY))
            return try jpeg(placed.composited(over: a), dpi: nil, kb: nil)
        case "merge-photo-signature":
            // Photo on top, signature underneath, same width, on white.
            let width = min(a.extent.width, 1200)
            let top = scaled(a, by: width / a.extent.width)
            let sign = scaled(b, by: width / b.extent.width)
            let cropTop = top.transformed(by: CGAffineTransform(translationX: -top.extent.minX, y: sign.extent.height - top.extent.minY))
            let cropSign = sign.transformed(by: CGAffineTransform(translationX: -sign.extent.minX, y: -sign.extent.minY))
            let canvas = CGRect(x: 0, y: 0, width: width, height: cropTop.extent.maxY)
            return try jpeg(cropTop.composited(over: cropSign.composited(over: white)).cropped(to: canvas), dpi: 300, kb: nil)
        default: // join-images
            let beside = (v["layout"] ?? "Side by side") == "Side by side"
            if beside {
                let h = min(a.extent.height, b.extent.height, 1600)
                let l = scaled(a, by: h / a.extent.height), r = scaled(b, by: h / b.extent.height)
                let left = l.transformed(by: CGAffineTransform(translationX: -l.extent.minX, y: -l.extent.minY))
                let right = r.transformed(by: CGAffineTransform(translationX: left.extent.width - r.extent.minX, y: -r.extent.minY))
                let canvas = CGRect(x: 0, y: 0, width: right.extent.maxX, height: max(left.extent.height, right.extent.height))
                return try jpeg(right.composited(over: left.composited(over: white)).cropped(to: canvas), dpi: nil, kb: nil)
            }
            let w = min(a.extent.width, b.extent.width, 1600)
            let t = scaled(a, by: w / a.extent.width), u = scaled(b, by: w / b.extent.width)
            let lower = u.transformed(by: CGAffineTransform(translationX: -u.extent.minX, y: -u.extent.minY))
            let upper = t.transformed(by: CGAffineTransform(translationX: -t.extent.minX, y: lower.extent.height - t.extent.minY))
            let canvas = CGRect(x: 0, y: 0, width: max(upper.extent.width, lower.extent.width), height: upper.extent.maxY)
            return try jpeg(upper.composited(over: lower.composited(over: white)).cropped(to: canvas), dpi: nil, kb: nil)
        }
    }

    // MARK: PDFs

    private static func pdf(_ v: [String: String], _ key: String = "pdf") throws -> PDFDocument {
        guard let url = v[key], let comma = url.firstIndex(of: ","),
              let data = Data(base64Encoded: String(url[url.index(after: comma)...])),
              let doc = PDFDocument(data: data) else { throw EzyPhotoError.failed("Copy a PDF first, then tap the PDF box.") }
        if doc.isLocked { throw EzyPhotoError.failed("This PDF has a password. Open it on ezyourlife.com instead.") }
        return doc
    }

    /// "1-3, 5, 8-" → zero-based page indexes, in order, within the page count.
    private static func pageList(_ s: String, count: Int) -> [Int] {
        var out: [Int] = []
        for part in s.split(separator: ",") {
            let bits = part.split(separator: "-", omittingEmptySubsequences: false).map { Int($0.trimmingCharacters(in: .whitespaces)) }
            guard let first = bits.first else { continue }
            let lo = first ?? 1
            let hi = bits.count > 1 ? (bits[1] ?? count) : lo
            if lo > hi { continue }
            for n in lo...hi where n >= 1 && n <= count && !out.contains(n - 1) { out.append(n - 1) }
        }
        return out
    }

    private static func pdfTool(_ id: String, _ v: [String: String]) throws -> EzyPhotoOutput {
        let doc = try pdf(v)
        guard doc.pageCount > 0 else { throw EzyPhotoError.failed("This PDF has no pages.") }
        switch id {
        case "pdf-to-text":
            var parts: [String] = []
            for i in 0..<doc.pageCount {
                let text = (doc.page(at: i)?.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                if !text.isEmpty { parts.append(doc.pageCount > 1 ? "Page \(i + 1)\n\(text)" : text) }
            }
            guard !parts.isEmpty else { throw EzyPhotoError.failed("No text found: this PDF is a scan. Use Image to Text on ezyourlife.com.") }
            return .text(parts.joined(separator: "\n\n"))
        case "pdf-to-jpg":
            let n = min(max(1, Int(v["page"] ?? "") ?? 1), doc.pageCount)
            guard let page = doc.page(at: n - 1) else { throw EzyPhotoError.failed("That page isn't in the PDF.") }
            let box = page.bounds(for: .mediaBox)
            let scale = min(2400 / max(box.width, box.height), 3)
            let picture = page.thumbnail(of: CGSize(width: box.width * scale, height: box.height * scale), for: .mediaBox)
            guard let data = picture.jpegData(compressionQuality: 0.9) else { throw EzyPhotoError.failed("Couldn't save the page.") }
            return .image(data, type: "public.jpeg")
        case "rotate-pdf":
            let t = v["turn"] ?? ""
            let by = t.hasPrefix("Left") ? 270 : t.hasPrefix("Upside") ? 180 : 90
            for i in 0..<doc.pageCount { if let p = doc.page(at: i) { p.rotation = (p.rotation + by) % 360 } }
            return .image(try pdfData(doc), type: "com.adobe.pdf")
        case "split-pdf":
            let keep = pageList(v["pages"] ?? "", count: doc.pageCount)
            guard !keep.isEmpty else { throw EzyPhotoError.failed("Name the pages to keep, like 1-3, 5. This PDF has \(doc.pageCount) pages.") }
            let out = PDFDocument()
            for (n, i) in keep.enumerated() { if let p = doc.page(at: i)?.copy() as? PDFPage { out.insert(p, at: n) } }
            return .image(try pdfData(out), type: "com.adobe.pdf")
        default: // merge-pdf
            let second = try pdf(v, "pdf2")
            for i in 0..<second.pageCount { if let p = second.page(at: i)?.copy() as? PDFPage { doc.insert(p, at: doc.pageCount) } }
            return .image(try pdfData(doc), type: "com.adobe.pdf")
        }
    }

    private static func pdfData(_ doc: PDFDocument) throws -> Data {
        guard let data = doc.dataRepresentation() else { throw EzyPhotoError.failed("Couldn't save the PDF.") }
        return data
    }

    /// One picture on one page: A4 with a small margin, or the picture's own size.
    private static func imagePDF(_ input: CIImage, a4: Bool) throws -> Data {
        let picture = UIImage(cgImage: try cgImage(input))
        let px = picture.size
        let landscape = px.width > px.height
        let page: CGSize = a4 ? (landscape ? CGSize(width: 842, height: 595) : CGSize(width: 595, height: 842)) : CGSize(width: px.width * 72 / 150, height: px.height * 72 / 150)
        let margin: CGFloat = a4 ? 24 : 0
        let area = CGRect(origin: .zero, size: page).insetBy(dx: margin, dy: margin)
        let k = min(area.width / px.width, area.height / px.height)
        let drawn = CGSize(width: px.width * k, height: px.height * k)
        let rect = CGRect(x: area.midX - drawn.width / 2, y: area.midY - drawn.height / 2, width: drawn.width, height: drawn.height)
        return UIGraphicsPDFRenderer(bounds: CGRect(origin: .zero, size: page)).pdfData { ctx in
            ctx.beginPage()
            picture.draw(in: rect)
        }
    }

    // MARK: Input

    private static func photo(_ v: [String: String], _ key: String = "photo") throws -> CIImage {
        guard let url = v[key], let comma = url.firstIndex(of: ","),
              let data = Data(base64Encoded: String(url[url.index(after: comma)...])),
              let image = CIImage(data: data, options: [.applyOrientationProperty: true]) else { throw EzyPhotoError.noPhoto }
        return image.transformed(by: CGAffineTransform(translationX: -image.extent.minX, y: -image.extent.minY))
    }

    private static func copiedData() -> Data? {
        let board = UIPasteboard.general
        for t in ["public.jpeg", "public.heic", "public.png", "public.heif", "public.image"] {
            if let d = board.data(forPasteboardType: t) { return d }
        }
        return nil
    }

    private static func range(_ s: String) -> ClosedRange<Double>? {
        let nums = s.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) }
        if nums.count >= 2 { return min(nums[0], nums[1])...max(nums[0], nums[1]) }
        if let one = nums.first { return max(1, one * 0.85)...one }
        return nil
    }

    private static func pixels(_ w: Double, _ h: Double, _ unit: String, dpi: Double) -> CGSize {
        let f: Double
        switch unit {
        case "cm": f = dpi / 2.54
        case "mm": f = dpi / 25.4
        case "inch": f = dpi
        default: f = 1
        }
        return CGSize(width: (w * f).rounded(), height: (h * f).rounded())
    }

    // MARK: Geometry

    /// Scales to cover the size and crops the rest; with faceAware, keeps the face in the upper middle.
    private static func fill(_ image: CIImage, _ size: CGSize, faceAware: Bool) -> CIImage {
        let e = image.extent
        let scale = max(size.width / e.width, size.height / e.height)
        let scaled = image.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: scale, kCIInputAspectRatioKey: 1])
        var cx = scaled.extent.midX, cy = scaled.extent.midY
        if faceAware, let face = (try? faceRects(image))?.max(by: { $0.width < $1.width }) {
            cx = face.midX * scale
            // Face centre about 55% up from the bottom, like passport rules.
            cy = face.midY * scale - size.height * 0.05
        }
        let x = min(max(cx - size.width / 2, scaled.extent.minX), scaled.extent.maxX - size.width)
        let y = min(max(cy - size.height / 2, scaled.extent.minY), scaled.extent.maxY - size.height)
        let crop = CGRect(x: x, y: y, width: size.width, height: size.height)
        return scaled.cropped(to: crop).transformed(by: CGAffineTransform(translationX: -crop.minX, y: -crop.minY))
    }

    /// Fits the whole image inside the size, on white or on a blurred copy of itself.
    private static func fit(_ image: CIImage, _ size: CGSize, blurredBackground: Bool) -> CIImage {
        let e = image.extent
        let scale = min(size.width / e.width, size.height / e.height)
        let scaled = image.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: scale, kCIInputAspectRatioKey: 1])
        let placed = scaled.transformed(by: CGAffineTransform(translationX: (size.width - scaled.extent.width) / 2 - scaled.extent.minX,
                                                             y: (size.height - scaled.extent.height) / 2 - scaled.extent.minY))
        let canvas = CGRect(origin: .zero, size: size)
        let back: CIImage = blurredBackground
            ? fill(image, size, faceAware: false).clampedToExtent().applyingGaussianBlur(sigma: 30).cropped(to: canvas)
            : CIImage(color: .white).cropped(to: canvas)
        return placed.composited(over: back).cropped(to: canvas)
    }

    private static func pixelate(_ image: CIImage, blocks: CGFloat) -> CIImage {
        let scale = max(image.extent.width, image.extent.height) / blocks
        return image.applyingFilter("CIPixellate", parameters: [kCIInputScaleKey: scale, kCIInputCenterKey: CIVector(x: 0, y: 0)]).cropped(to: image.extent)
    }

    private static func autoAdjust(_ image: CIImage) -> CIImage {
        image.autoAdjustmentFilters(options: [.redEye: false]).reduce(image) { img, f in
            f.setValue(img, forKey: kCIInputImageKey)
            return f.outputImage ?? img
        }
    }

    private static func sharpen(_ image: CIImage, amount: Double) -> CIImage {
        image.applyingFilter("CINoiseReduction", parameters: ["inputNoiseLevel": 0.02, "inputSharpness": 0.4])
            .applyingFilter("CISharpenLuminance", parameters: [kCIInputSharpnessKey: amount])
            .cropped(to: image.extent)
    }

    // MARK: Vision

    private static func faceRects(_ image: CIImage) throws -> [CGRect] {
        let request = VNDetectFaceRectanglesRequest()
        try VNImageRequestHandler(ciImage: image).perform([request])
        let e = image.extent
        return (request.results ?? []).map { o in
            CGRect(x: e.minX + o.boundingBox.minX * e.width, y: e.minY + o.boundingBox.minY * e.height,
                   width: o.boundingBox.width * e.width, height: o.boundingBox.height * e.height)
        }
    }

    /// White where the person or product is, black elsewhere.
    private static func subjectMask(_ image: CIImage) throws -> CIImage? {
        if #available(iOS 17.0, *) {
            let request = VNGenerateForegroundInstanceMaskRequest()
            let handler = VNImageRequestHandler(ciImage: image)
            try handler.perform([request])
            if let result = request.results?.first {
                let buffer = try result.generateScaledMaskForImage(forInstances: result.allInstances, from: handler)
                return CIImage(cvPixelBuffer: buffer)
            }
            return nil
        }
        let request = VNGeneratePersonSegmentationRequest()
        request.qualityLevel = .balanced
        try VNImageRequestHandler(ciImage: image).perform([request])
        guard let buffer = request.results?.first?.pixelBuffer else { return nil }
        let mask = CIImage(cvPixelBuffer: buffer)
        return mask.transformed(by: CGAffineTransform(scaleX: image.extent.width / mask.extent.width, y: image.extent.height / mask.extent.height))
    }

    // MARK: Drawing

    private static func cgImage(_ image: CIImage) throws -> CGImage {
        guard let cg = context.createCGImage(image, from: image.extent) else { throw EzyPhotoError.failed("Couldn't make the picture.") }
        return cg
    }

    private static func overlay(_ id: String, _ input: CIImage, _ v: [String: String]) throws -> Data {
        let cg = try cgImage(input)
        let w = CGFloat(cg.width), h = CGFloat(cg.height)
        let band: CGFloat = id == "add-name-dob-photo" ? h * 0.18 : 0
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let image = UIGraphicsImageRenderer(size: CGSize(width: w, height: h + band), format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: w, height: h + band))
            UIImage(cgImage: cg).draw(in: CGRect(x: 0, y: 0, width: w, height: h))
            let para = NSMutableParagraphStyle()
            para.alignment = .center
            switch id {
            case "add-name-dob-photo":
                let font = UIFont.boldSystemFont(ofSize: band * 0.32)
                let text = "\(v["name"] ?? "")\n\(v["dob"] ?? "")"
                (text as NSString).draw(in: CGRect(x: 4, y: h + band * 0.08, width: w - 8, height: band * 0.9),
                                        withAttributes: [.font: font, .foregroundColor: UIColor.black, .paragraphStyle: para])
            case "watermark-images":
                let text = v["text"] ?? ""
                let font = UIFont.boldSystemFont(ofSize: max(18, w / 14))
                let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: UIColor.white.withAlphaComponent(0.35)]
                let g = ctx.cgContext
                g.saveGState()
                g.translateBy(x: w / 2, y: h / 2)
                g.rotate(by: -.pi / 6)
                let step = font.lineHeight * 3
                var y = -max(w, h)
                while y < max(w, h) {
                    (text as NSString).draw(at: CGPoint(x: -max(w, h), y: y), withAttributes: attrs)
                    (text as NSString).draw(at: CGPoint(x: 0, y: y + step / 2), withAttributes: attrs)
                    y += step
                }
                g.restoreGState()
            default:
                let text = v["text"] ?? ""
                let font = UIFont.boldSystemFont(ofSize: max(18, w / 16))
                let shadow = NSShadow()
                shadow.shadowColor = UIColor.black.withAlphaComponent(0.7)
                shadow.shadowBlurRadius = 6
                let height = font.lineHeight * 2.4
                let pos = v["position"] ?? "Bottom"
                let y = pos == "Top" ? h * 0.04 : pos == "Middle" ? (h - height) / 2 : h - height - h * 0.04
                (text as NSString).draw(in: CGRect(x: w * 0.04, y: y, width: w * 0.92, height: height),
                                        withAttributes: [.font: font, .foregroundColor: UIColor.white, .shadow: shadow, .paragraphStyle: para])
            }
        }
        guard let out = image.cgImage else { throw EzyPhotoError.failed("Couldn't make the picture.") }
        return try encode(out, type: "public.jpeg", quality: 0.92, dpi: nil)
    }

    private static func signature(_ name: String) throws -> EzyPhotoOutput {
        let text = name.trimmingCharacters(in: .whitespaces)
        guard !text.isEmpty else { throw EzyPhotoError.failed("Add your name.") }
        let size = CGSize(width: 1200, height: 400)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let image = UIGraphicsImageRenderer(size: size, format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: size))
            let font = UIFont(name: "SnellRoundhand-Bold", size: 150) ?? UIFont.italicSystemFont(ofSize: 120)
            let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: UIColor(red: 0.05, green: 0.1, blue: 0.45, alpha: 1)]
            let s = (text as NSString).size(withAttributes: attrs)
            let scale = min(1, (size.width - 80) / s.width)
            ctx.cgContext.translateBy(x: size.width / 2, y: size.height / 2)
            ctx.cgContext.scaleBy(x: scale, y: scale)
            (text as NSString).draw(at: CGPoint(x: -s.width / 2, y: -s.height / 2), withAttributes: attrs)
        }
        guard let cg = image.cgImage else { throw EzyPhotoError.failed("Couldn't make the signature.") }
        return .image(try encode(cg, type: "public.png", quality: 1, dpi: 300), type: "public.png")
    }

    // MARK: Encoding

    private static func png(_ image: CIImage) throws -> Data {
        try encode(try cgImage(image), type: "public.png", quality: 1, dpi: nil)
    }

    /// JPEG, optionally with a DPI and squeezed or padded into a file-size range in KB.
    private static func jpeg(_ image: CIImage, dpi: Double?, kb: ClosedRange<Double>?) throws -> Data {
        let cg = try cgImage(image)
        guard let kb else { return try encode(cg, type: "public.jpeg", quality: 0.9, dpi: dpi) }
        let maxBytes = Int(kb.upperBound * 1024), minBytes = Int(kb.lowerBound * 1024)
        var best = try encode(cg, type: "public.jpeg", quality: 0.95, dpi: dpi)
        if best.count > maxBytes {
            var lo = 0.05, hi = 0.95
            var fitting: Data?
            for _ in 0..<8 {
                let q = (lo + hi) / 2
                let d = try encode(cg, type: "public.jpeg", quality: q, dpi: dpi)
                if d.count <= maxBytes { fitting = d; lo = q } else { hi = q }
            }
            if let fitting { best = fitting } else {
                // Still too big at the lowest quality: make the picture smaller.
                let smaller = image.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: 0.7, kCIInputAspectRatioKey: 1])
                return try jpeg(smaller, dpi: dpi, kb: kb)
            }
        }
        if best.count < minBytes { best = padJPEG(best, to: minBytes + 512) }
        return best
    }

    /// Adds a comment block so a JPEG reaches a minimum file size (forms that reject small files).
    private static func padJPEG(_ data: Data, to target: Int) -> Data {
        guard data.count >= 2, data[0] == 0xFF, data[1] == 0xD8 else { return data }
        var out = Data([0xFF, 0xD8])
        var need = target - data.count
        while need > 4 {
            let chunk = min(need - 4, 65_000)
            out.append(contentsOf: [0xFF, 0xFE, UInt8((chunk + 2) >> 8), UInt8((chunk + 2) & 0xFF)])
            out.append(Data(repeating: 0x20, count: chunk))
            need -= chunk + 4
        }
        out.append(data.dropFirst(2))
        return out
    }

    private static func encode(_ cg: CGImage, type: String, quality: Double, dpi: Double?) throws -> Data {
        let data = NSMutableData()
        guard let dest = CGImageDestinationCreateWithData(data, type as CFString, 1, nil) else { throw EzyPhotoError.failed("Couldn't save the picture.") }
        var props: [CFString: Any] = [kCGImageDestinationLossyCompressionQuality: quality]
        if let dpi {
            props[kCGImagePropertyDPIWidth] = dpi
            props[kCGImagePropertyDPIHeight] = dpi
            props[kCGImagePropertyJFIFDictionary] = [kCGImagePropertyJFIFXDensity: dpi, kCGImagePropertyJFIFYDensity: dpi, kCGImagePropertyJFIFDensityUnit: 1]
        }
        CGImageDestinationAddImage(dest, cg, props as CFDictionary)
        guard CGImageDestinationFinalize(dest) else { throw EzyPhotoError.failed("Couldn't save the picture.") }
        return data as Data
    }

    // MARK: Details

    /// The picked photo's original file, or the copied one.
    private static func rawPhoto(_ v: [String: String]) -> Data? {
        if let url = v["photo"], let comma = url.firstIndex(of: ","), let data = Data(base64Encoded: String(url[url.index(after: comma)...])) { return data }
        return copiedData()
    }

    private static func editMetadata(_ v: [String: String]) throws -> EzyPhotoOutput {
        let cg = try cgImage(try photo(v))
        var tiff: [CFString: Any] = [:], iptc: [CFString: Any] = [:]
        if let t = v["title"], !t.isEmpty { tiff[kCGImagePropertyTIFFImageDescription] = t; iptc[kCGImagePropertyIPTCObjectName] = t }
        if let a = v["author"], !a.isEmpty { tiff[kCGImagePropertyTIFFArtist] = a; iptc[kCGImagePropertyIPTCByline] = [a] }
        if let c = v["copyright"], !c.isEmpty {
            let line = c.contains("©") ? c : "© \(Calendar.current.component(.year, from: Date())) \(c)"
            tiff[kCGImagePropertyTIFFCopyright] = line; iptc[kCGImagePropertyIPTCCopyrightNotice] = line
        }
        guard !tiff.isEmpty else { throw EzyPhotoError.failed("Add a title, author or copyright.") }
        let data = NSMutableData()
        guard let dest = CGImageDestinationCreateWithData(data, "public.jpeg" as CFString, 1, nil) else { throw EzyPhotoError.failed("Couldn't save the picture.") }
        let props: [CFString: Any] = [kCGImageDestinationLossyCompressionQuality: 0.92, kCGImagePropertyTIFFDictionary: tiff, kCGImagePropertyIPTCDictionary: iptc]
        CGImageDestinationAddImage(dest, cg, props as CFDictionary)
        guard CGImageDestinationFinalize(dest) else { throw EzyPhotoError.failed("Couldn't save the picture.") }
        return .image(data as Data, type: "public.jpeg")
    }

    private static func metadata(_ v: [String: String], detailed: Bool) throws -> String {
        guard let data = rawPhoto(v), let source = CGImageSourceCreateWithData(data as CFData, nil),
              let p = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] else { throw EzyPhotoError.noPhoto }
        let w = p[kCGImagePropertyPixelWidth] as? Double ?? 0, h = p[kCGImagePropertyPixelHeight] as? Double ?? 0
        let dpi = p[kCGImagePropertyDPIWidth] as? Double ?? 72
        var lines = [
            "Size: \(Int(w)) × \(Int(h)) px",
            "DPI: \(Int(dpi))",
            String(format: "Print size at %d DPI: %.1f × %.1f cm", Int(dpi), w / dpi * 2.54, h / dpi * 2.54),
            String(format: "File: %.0f KB", Double(data.count) / 1024),
        ]
        if detailed {
            let tiff = p[kCGImagePropertyTIFFDictionary] as? [CFString: Any] ?? [:]
            let exif = p[kCGImagePropertyExifDictionary] as? [CFString: Any] ?? [:]
            if let make = tiff[kCGImagePropertyTIFFMake] as? String { lines.append("Camera: \(make) \(tiff[kCGImagePropertyTIFFModel] as? String ?? "")") }
            if let date = exif[kCGImagePropertyExifDateTimeOriginal] as? String { lines.append("Taken: \(date)") }
            lines.append(p[kCGImagePropertyGPSDictionary] != nil ? "Location: saved in the photo" : "Location: none")
        }
        return lines.joined(separator: "\n")
    }

    private static func stripMetadata(_ v: [String: String]) throws -> EzyPhotoOutput {
        // Copy the original without its details when possible (no quality loss), else re-save the photo.
        if let data = rawPhoto(v), let source = CGImageSourceCreateWithData(data as CFData, nil), let type = CGImageSourceGetType(source) {
            let out = NSMutableData()
            if let dest = CGImageDestinationCreateWithData(out, type, 1, nil) {
                let options: [CFString: Any] = [
                    kCGImageDestinationMetadata: CGImageMetadataCreateMutable(),
                    kCGImageDestinationMergeMetadata: false,
                    kCGImageMetadataShouldExcludeGPS: true,
                    kCGImageMetadataShouldExcludeXMP: true,
                ]
                var error: Unmanaged<CFError>?
                if CGImageDestinationCopyImageSource(dest, source, options as CFDictionary, &error) {
                    return .image(out as Data, type: type as String)
                }
            }
        }
        return .image(try jpeg(try photo(v), dpi: nil, kb: nil), type: "public.jpeg")
    }

    private static func colours(_ image: CIImage) throws -> String {
        let small = image.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: 48 / max(image.extent.width, image.extent.height), kCIInputAspectRatioKey: 1])
        let cg = try cgImage(small)
        let w = cg.width, h = cg.height
        var pixels = [UInt8](repeating: 0, count: w * h * 4)
        guard let ctx = CGContext(data: &pixels, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                  space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { throw EzyPhotoError.failed("Couldn't read the colours.") }
        ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
        var buckets: [Int: (n: Int, r: Int, g: Int, b: Int)] = [:]
        for i in stride(from: 0, to: pixels.count, by: 4) {
            let r = Int(pixels[i]), g = Int(pixels[i + 1]), b = Int(pixels[i + 2])
            let key = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5)
            let cur = buckets[key] ?? (0, 0, 0, 0)
            buckets[key] = (cur.n + 1, cur.r + r, cur.g + g, cur.b + b)
        }
        let top = buckets.values.sorted { $0.n > $1.n }.prefix(6)
        let total = Double(w * h)
        return "Main colours:\n" + top.map { c in
            let hex = String(format: "#%02X%02X%02X", c.r / c.n, c.g / c.n, c.b / c.n)
            return "\(hex)  RGB(\(c.r / c.n), \(c.g / c.n), \(c.b / c.n))  \(Int(Double(c.n) / total * 100))%"
        }.joined(separator: "\n")
    }
}

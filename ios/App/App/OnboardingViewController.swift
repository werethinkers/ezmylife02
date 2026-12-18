import UIKit
import Photos
import AVFoundation

/*
 * First-run screen, shown once before the web view loads (SceneDelegate.swift): asks for Photos,
 * Camera and Microphone up front, the way Raycast's own first-run flow does, instead of each app
 * silently hitting a permission prompt the first time it happens to need one. The keyboard itself
 * can't be turned on from code (no iOS API for that), so its row only opens Settings and explains
 * the two taps needed there.
 *
 * Shown once: OnboardingViewController.shown remembers it (UserDefaults.standard). A person who
 * denies a permission here can still grant it later from the Settings app; this screen never nags.
 */
final class OnboardingViewController: UIViewController {
    static var shown: Bool {
        get { UserDefaults.standard.bool(forKey: "ezy.onboardingShown") }
        set { UserDefaults.standard.set(newValue, forKey: "ezy.onboardingShown") }
    }

    private let brand = UIColor(red: 1.0, green: 0.42, blue: 0.29, alpha: 1) // Ezyourlife coral
    private let onDone: () -> Void
    private var rows: [PermissionRow] = []

    init(onDone: @escaping () -> Void) {
        self.onDone = onDone
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 1, green: 0.973, blue: 0.925, alpha: 1) // matches the splash background

        let badge = UILabel()
        badge.text = "EZ"
        badge.textAlignment = .center
        badge.font = .systemFont(ofSize: 15, weight: .heavy)
        badge.backgroundColor = UIColor(red: 1, green: 0.78, blue: 0, alpha: 1)
        badge.layer.cornerRadius = 16
        badge.layer.masksToBounds = true
        badge.widthAnchor.constraint(equalToConstant: 48).isActive = true
        badge.heightAnchor.constraint(equalToConstant: 48).isActive = true

        let title = UILabel()
        title.text = "Before you start"
        title.font = .systemFont(ofSize: 28, weight: .heavy)
        title.numberOfLines = 0

        let subtitle = UILabel()
        subtitle.text = "A few permissions make EZYOURLIFE and its keyboard work smoothly. You can change any of these later in Settings."
        subtitle.font = .systemFont(ofSize: 15)
        subtitle.textColor = .darkGray
        subtitle.numberOfLines = 0

        let header = UIStackView(arrangedSubviews: [badge, title, subtitle])
        header.axis = .vertical
        header.spacing = 8
        header.setCustomSpacing(14, after: badge)
        header.translatesAutoresizingMaskIntoConstraints = false

        rows = [
            PermissionRow(icon: "photo.on.rectangle", title: "Photos",
                          detail: "Pick a photo for a tool, and see recent photos right in the keyboard.",
                          request: Self.requestPhotos),
            PermissionRow(icon: "camera", title: "Camera",
                          detail: "Scan a document or card, or take a photo for a tool.",
                          request: Self.requestCamera),
            PermissionRow(icon: "mic", title: "Microphone",
                          detail: "Record a voice note, or dictate a command to the keyboard.",
                          request: Self.requestMicrophone),
            PermissionRow(icon: "keyboard", title: "EZYOURLIFE Keyboard",
                          detail: "Type / in any app for shortcuts and AI tools. iOS needs this turned on in Settings \u{2014} tap to open it.",
                          request: { done in Self.openKeyboardSettings(); done() }),
        ]

        let rowsStack = UIStackView(arrangedSubviews: rows)
        rowsStack.axis = .vertical
        rowsStack.spacing = 12
        rowsStack.translatesAutoresizingMaskIntoConstraints = false

        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        let content = UIStackView(arrangedSubviews: [header, rowsStack])
        content.axis = .vertical
        content.spacing = 28
        content.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(content)

        let continueBtn = UIButton(type: .system)
        continueBtn.setTitle("Continue", for: .normal)
        continueBtn.titleLabel?.font = .systemFont(ofSize: 17, weight: .bold)
        continueBtn.setTitleColor(.white, for: .normal)
        continueBtn.backgroundColor = UIColor(red: 0.67, green: 0.08, blue: 0.42, alpha: 1)
        continueBtn.layer.cornerRadius = 14
        continueBtn.addTarget(self, action: #selector(finish), for: .touchUpInside)
        continueBtn.translatesAutoresizingMaskIntoConstraints = false

        view.addSubview(scroll)
        view.addSubview(continueBtn)
        NSLayoutConstraint.activate([
            scroll.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 24),
            scroll.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            scroll.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
            scroll.bottomAnchor.constraint(equalTo: continueBtn.topAnchor, constant: -16),

            content.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            content.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -8),
            content.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            content.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            content.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor),

            continueBtn.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            continueBtn.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
            continueBtn.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -20),
            continueBtn.heightAnchor.constraint(equalToConstant: 54),
        ])
    }

    @objc private func finish() {
        Self.shown = true
        onDone()
    }

    // MARK: Permission requests (fire-and-forget: the row shows the result, the screen never blocks on them)

    private static func requestPhotos(_ done: @escaping () -> Void) {
        PHPhotoLibrary.requestAuthorization(for: .readWrite) { _ in DispatchQueue.main.async(execute: done) }
    }

    private static func requestCamera(_ done: @escaping () -> Void) {
        AVCaptureDevice.requestAccess(for: .video) { _ in DispatchQueue.main.async(execute: done) }
    }

    private static func requestMicrophone(_ done: @escaping () -> Void) {
        AVAudioSession.sharedInstance().requestRecordPermission { _ in DispatchQueue.main.async(execute: done) }
    }

    private static func openKeyboardSettings() {
        guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
        UIApplication.shared.open(url)
    }
}

/// One row: an icon, a title and a one-line explanation, with a button that asks for that permission
/// (or opens Settings, for the keyboard) and then shows a checkmark.
private final class PermissionRow: UIView {
    private let button = UIButton(type: .system)
    private let request: (@escaping () -> Void) -> Void

    init(icon: String, title: String, detail: String, request: @escaping (@escaping () -> Void) -> Void) {
        self.request = request
        super.init(frame: .zero)
        backgroundColor = .white
        layer.cornerRadius = 16
        layer.shadowColor = UIColor.black.cgColor
        layer.shadowOpacity = 0.06
        layer.shadowRadius = 6
        layer.shadowOffset = CGSize(width: 0, height: 2)

        let iconView = UIImageView(image: UIImage(systemName: icon, withConfiguration: UIImage.SymbolConfiguration(pointSize: 20, weight: .semibold)))
        iconView.tintColor = UIColor(red: 1.0, green: 0.42, blue: 0.29, alpha: 1)
        iconView.contentMode = .center
        iconView.widthAnchor.constraint(equalToConstant: 36).isActive = true

        let titleLabel = UILabel()
        titleLabel.text = title
        titleLabel.font = .systemFont(ofSize: 16, weight: .semibold)
        let detailLabel = UILabel()
        detailLabel.text = detail
        detailLabel.font = .systemFont(ofSize: 13)
        detailLabel.textColor = .darkGray
        detailLabel.numberOfLines = 0
        let texts = UIStackView(arrangedSubviews: [titleLabel, detailLabel])
        texts.axis = .vertical
        texts.spacing = 2

        button.setTitle("Allow", for: .normal)
        button.titleLabel?.font = .systemFont(ofSize: 14, weight: .bold)
        button.setTitleColor(UIColor(red: 0.67, green: 0.08, blue: 0.42, alpha: 1), for: .normal)
        button.widthAnchor.constraint(greaterThanOrEqualToConstant: 60).isActive = true
        button.addTarget(self, action: #selector(tapped), for: .touchUpInside)
        button.setContentHuggingPriority(.required, for: .horizontal)

        let row = UIStackView(arrangedSubviews: [iconView, texts, button])
        row.axis = .horizontal
        row.spacing = 12
        row.alignment = .center
        row.translatesAutoresizingMaskIntoConstraints = false
        addSubview(row)
        NSLayoutConstraint.activate([
            row.topAnchor.constraint(equalTo: topAnchor, constant: 14),
            row.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -14),
            row.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 14),
            row.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -14),
        ])
    }
    required init?(coder: NSCoder) { fatalError() }

    @objc private func tapped() {
        button.isEnabled = false
        button.setTitle("\u{2026}", for: .normal)
        request { [weak self] in
            self?.button.setTitle("\u{2713} Done", for: .normal)
        }
    }
}

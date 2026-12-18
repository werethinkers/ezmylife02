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
        badge.textColor = .white
        badge.textAlignment = .center
        badge.font = .systemFont(ofSize: 20, weight: .heavy)
        badge.backgroundColor = brand
        badge.layer.cornerRadius = 18
        badge.layer.masksToBounds = true
        badge.layer.shadowColor = brand.cgColor
        badge.layer.shadowOpacity = 0.35
        badge.layer.shadowRadius = 10
        badge.layer.shadowOffset = CGSize(width: 0, height: 4)
        badge.widthAnchor.constraint(equalToConstant: 56).isActive = true
        badge.heightAnchor.constraint(equalToConstant: 56).isActive = true

        let eyebrow = UILabel()
        eyebrow.text = "WELCOME TO EZYOURLIFE"
        eyebrow.font = .systemFont(ofSize: 12, weight: .bold)
        eyebrow.textColor = brand

        let title = UILabel()
        title.text = "Let's get you set up"
        title.font = .systemFont(ofSize: 30, weight: .heavy)
        title.textColor = UIColor(white: 0.08, alpha: 1)
        title.numberOfLines = 0

        let subtitle = UILabel()
        subtitle.text = "A few permissions make the app and its keyboard work smoothly \u{2014} one tap each, right here. You can change any of these later in Settings."
        subtitle.font = .systemFont(ofSize: 15)
        subtitle.textColor = .darkGray
        subtitle.numberOfLines = 0

        let header = UIStackView(arrangedSubviews: [badge, eyebrow, title, subtitle])
        header.axis = .vertical
        header.spacing = 6
        header.setCustomSpacing(16, after: badge)
        header.setCustomSpacing(10, after: title)
        header.translatesAutoresizingMaskIntoConstraints = false

        rows = [
            PermissionRow(icon: "photo.on.rectangle", title: "Photos", badge: nil,
                          detail: "Pick a photo for a tool, and see recent photos right in the keyboard.",
                          request: Self.requestPhotos),
            PermissionRow(icon: "camera", title: "Camera", badge: nil,
                          detail: "Scan a document or card, or take a photo for a tool.",
                          request: Self.requestCamera),
            PermissionRow(icon: "mic", title: "Microphone", badge: nil,
                          detail: "Record a voice note, or dictate a command to the keyboard.",
                          request: Self.requestMicrophone),
            PermissionRow(icon: "keyboard", title: "EZYOURLIFE Keyboard", badge: "1",
                          detail: "Type / in any app for shortcuts and AI tools. iOS needs this turned on in Settings \u{2014} tap to open it.",
                          request: { done in Self.openKeyboardSettings(); done() }),
            PermissionRow(icon: "link", title: "Connect your account", badge: "2",
                          detail: "Pairs the keyboard with your EZYOURLIFE account, so it can run your apps. Tap Continue below \u{2014} we'll take you straight there.",
                          request: nil),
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
        // Lands on the Keyboard settings page instead of home, since that's the one step
        // left (signing in / connecting) that can't happen from this native screen.
        MainViewController.landingPath = "/keyboard"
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
    /// nil means this row has nothing to tap here (e.g. "Connect", which happens after Continue).
    private let request: ((@escaping () -> Void) -> Void)?

    init(icon: String, title: String, badge: String?, detail: String, request: ((@escaping () -> Void) -> Void)?) {
        self.request = request
        super.init(frame: .zero)
        backgroundColor = .white
        layer.cornerRadius = 16
        layer.shadowColor = UIColor.black.cgColor
        layer.shadowOpacity = 0.06
        layer.shadowRadius = 6
        layer.shadowOffset = CGSize(width: 0, height: 2)

        let iconBg = UIView()
        iconBg.backgroundColor = UIColor(red: 1.0, green: 0.42, blue: 0.29, alpha: 0.12)
        iconBg.layer.cornerRadius = 10
        let iconView = UIImageView(image: UIImage(systemName: icon, withConfiguration: UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold)))
        iconView.tintColor = UIColor(red: 1.0, green: 0.42, blue: 0.29, alpha: 1)
        iconView.contentMode = .center
        iconView.translatesAutoresizingMaskIntoConstraints = false
        iconBg.addSubview(iconView)
        iconBg.widthAnchor.constraint(equalToConstant: 40).isActive = true
        iconBg.heightAnchor.constraint(equalToConstant: 40).isActive = true
        NSLayoutConstraint.activate([
            iconView.centerXAnchor.constraint(equalTo: iconBg.centerXAnchor),
            iconView.centerYAnchor.constraint(equalTo: iconBg.centerYAnchor),
        ])

        let titleLabel = UILabel()
        titleLabel.text = badge.map { "\($0)  \(title)" } ?? title
        titleLabel.font = .systemFont(ofSize: 16, weight: .semibold)
        let detailLabel = UILabel()
        detailLabel.text = detail
        detailLabel.font = .systemFont(ofSize: 13)
        detailLabel.textColor = .darkGray
        detailLabel.numberOfLines = 0
        let texts = UIStackView(arrangedSubviews: [titleLabel, detailLabel])
        texts.axis = .vertical
        texts.spacing = 2

        if request != nil {
            button.setTitle("Allow", for: .normal)
            button.setTitleColor(UIColor(red: 0.67, green: 0.08, blue: 0.42, alpha: 1), for: .normal)
            button.addTarget(self, action: #selector(tapped), for: .touchUpInside)
        } else {
            button.setTitle("Next \u{2192}", for: .normal)
            button.setTitleColor(.lightGray, for: .normal)
            button.isUserInteractionEnabled = false
        }
        button.titleLabel?.font = .systemFont(ofSize: 14, weight: .bold)
        button.widthAnchor.constraint(greaterThanOrEqualToConstant: 60).isActive = true
        button.setContentHuggingPriority(.required, for: .horizontal)

        let row = UIStackView(arrangedSubviews: [iconBg, texts, button])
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
        guard let request else { return }
        button.isEnabled = false
        button.setTitle("\u{2026}", for: .normal)
        request { [weak self] in
            self?.button.setTitle("\u{2713} Done", for: .normal)
        }
    }
}

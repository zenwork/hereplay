import AVFoundation
import SwiftUI
import VisionKit

@main
struct HereplayApp: App {
    var body: some Scene {
        WindowGroup { GuestView() }
    }
}

private struct GuestView: View {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var guest = GuestSession()
    @State private var showScanner = false
    @State private var scanError: String?
    @State private var invitationText = ""

    private var isPlaying: Bool {
        if case .playing = guest.phase { return true }
        return false
    }

    var body: some View {
        GeometryReader { geometry in
            let compact = geometry.size.width < 440 || geometry.size.height < 620
            let inset: CGFloat = compact ? Design.Size.space4 : Design.Size.space5
            let width = max(0, min(Design.Size.playerWidth, geometry.size.width - 2 * inset))
            ScrollView {
                VStack(alignment: .leading, spacing: compact ? Design.Size.space3 : Design.Size.space5) {
                    HStack(spacing: Design.Size.space2) {
                        Wordmark()
                        Text("Guest")
                            .font(Design.Typeface.label)
                            .padding(.horizontal, Design.Size.space2)
                            .frame(minHeight: 30)
                            .modifier(PanelModifier(radius: Design.Size.radiusPill))
                        Spacer(minLength: 0)
                        if guest.canReconnect {
                            Button { guest.leave() } label: {
                                Text("Leave").underline().frame(minHeight: Design.Size.tapMin)
                            }
                            .buttonStyle(.plain)
                            .font(Design.Typeface.label)
                        }
                    }
                    .frame(minHeight: Design.Size.tapMin)
                    content
                }
                .frame(width: width, alignment: .leading)
                .padding(.bottom, Design.Size.space5)
                .frame(maxWidth: .infinity)
            }
            .environment(\.compactGameLayout, compact)
        }
        .font(Design.Typeface.body)
        // Screens carry no color yet, so every game uses yellow.
        .background((isPlaying ? Design.Theme.yellow : Design.Theme.app).ground.ignoresSafeArea())
        .foregroundColor(Design.Palette.ink)
        .tint(Design.Palette.ink)
        .preferredColorScheme(.light)
        .sheet(isPresented: $showScanner) {
            NavigationStack {
                InvitationScanner { invitation in
                    showScanner = false
                    useInvitation(invitation)
                } failed: {
                    showScanner = false
                    scanError = "The camera is unavailable. Paste an invitation to join."
                }
                .navigationTitle("Scan invitation")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { showScanner = false }
                    }
                }
            }
        }
        .onChange(of: scenePhase) { phase in
            if phase == .background { guest.suspend() }
        }
    }

    @ViewBuilder private var content: some View {
        switch guest.phase {
        case .ready:
            joinForm
        case .connecting:
            ProgressView("Joining the game…").accessibilityIdentifier("connecting")
        case .pending(let code):
            Text("Waiting for approval")
                .font(Design.Typeface.section)
                .accessibilityAddTraits(.isHeader)
            Text(code)
                .font(Design.Typeface.code)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
                .accessibilityIdentifier("approval-code")
                .padding(.vertical, Design.Size.space3)
                .frame(maxWidth: .infinity)
                .modifier(PanelModifier(lineWidth: Design.Size.stroke))
            Text("Show this code to the host.")
        case .playing(let screen):
            if scenePhase == .active {
                ScreenView(screen: screen, action: guest.act)
            }
        case .disconnected(let detail):
            Text(detail)
                .font(Design.Typeface.strong)
                .padding(Design.Size.space5)
                .frame(maxWidth: .infinity, alignment: .leading)
                .modifier(PanelModifier())
            if guest.canReconnect {
                Button("Reconnect", action: guest.reconnect).buttonStyle(GameButtonStyle())
                DisclosureGroup {
                    invitationControls(updating: true)
                        .padding(.top, Design.Size.space2)
                } label: {
                    Text("Use updated invitation")
                        .font(Design.Typeface.strong)
                        .frame(minHeight: Design.Size.tapMin)
                }
            } else {
                joinForm
            }
        }
    }

    private var joinForm: some View {
        VStack(alignment: .leading, spacing: Design.Size.space3) {
            Text("Join a game")
                .font(Design.Typeface.title)
                .accessibilityAddTraits(.isHeader)
            Text("Join the host’s Wi-Fi, then use their invitation.")
            invitationControls(updating: false)
        }
    }

    private func invitationControls(updating: Bool) -> some View {
        VStack(alignment: .leading, spacing: Design.Size.space3) {
            if updating { Text("Join the host’s Wi-Fi, then use their updated invitation.") }
            if DataScannerViewController.isSupported {
                Button("Scan invitation") { Task { await scan() } }.buttonStyle(GameButtonStyle())
            }
            if let scanError { Text(scanError).foregroundColor(Design.Palette.error) }
            PasteButton(payloadType: String.self) { items in
                guard let invitation = items.first else { return }
                invitationText = ""
                useInvitation(invitation)
            }
            .accessibilityLabel("Paste invitation")
            .controlSize(.large)
            .frame(minHeight: Design.Size.tapMin)
            DisclosureGroup {
                VStack(alignment: .leading, spacing: Design.Size.space3) {
                    TextField("Invitation", text: $invitationText)
                        .accessibilityIdentifier("invitation")
                        .textFieldStyle(.plain)
                        .padding(.horizontal, Design.Size.space3)
                        .frame(minHeight: Design.Size.tapMin)
                        .modifier(PanelModifier(radius: Design.Size.radiusSm))
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.join)
                        .onSubmit(submitInvitation)
                    Button(updating ? "Reconnect" : "Join", action: submitInvitation)
                        .buttonStyle(GameButtonStyle(primary: false))
                        .disabled(invitationText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                .padding(.top, Design.Size.space2)
            } label: {
                Text("Enter invitation")
                    .font(Design.Typeface.label)
                    .frame(minHeight: Design.Size.tapMin)
            }
        }
    }

    private func submitInvitation() {
        let text = invitationText
        invitationText = ""
        useInvitation(text)
    }

    private func useInvitation(_ text: String) {
        if guest.canReconnect { guest.reconnect(using: text) }
        else { guest.join(text) }
    }

    private func scan() async {
        scanError = nil
        let authorized = await AVCaptureDevice.requestAccess(for: .video)
        if authorized && DataScannerViewController.isAvailable {
            showScanner = true
        } else {
            scanError = "Allow camera access in Settings or paste an invitation to join."
        }
    }
}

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
        ScrollView {
            VStack(alignment: .leading, spacing: Design.Size.space5) {
                HStack(spacing: Design.Size.space3) {
                    Wordmark()
                    Text("Guest")
                        .font(Design.Typeface.label)
                        .padding(.horizontal, Design.Size.space3)
                        .frame(minHeight: 32)
                        .modifier(PanelModifier(radius: 16))
                    Spacer()
                    if guest.canReconnect {
                        Button { guest.leave() } label: {
                            Text("Leave").underline().frame(minHeight: Design.Size.tapMin)
                        }
                        .buttonStyle(.plain)
                        .font(Design.Typeface.strong)
                    }
                }
                .frame(minHeight: Design.Size.tapMin)
                content
            }
            .frame(maxWidth: Design.Size.playerWidth)
            .padding(.horizontal, Design.Size.space5)
            .padding(.bottom, Design.Size.space6)
            .frame(maxWidth: .infinity)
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
                    guest.join(invitation)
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
            ProgressView("Verifying the host…").accessibilityIdentifier("connecting")
        case .pending(let code):
            Text("Waiting for host approval")
                .font(Design.Typeface.title)
                .accessibilityAddTraits(.isHeader)
            Text(code)
                .font(.system(size: 88, weight: .bold, design: .monospaced))
                .lineLimit(1)
                .minimumScaleFactor(0.5)
                .accessibilityIdentifier("approval-code")
                .padding(.vertical, Design.Size.space6)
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
            }
            joinForm
        }
    }

    private var joinForm: some View {
        VStack(alignment: .leading, spacing: Design.Size.space4) {
            Text("Join a game")
                .font(Design.Typeface.title)
                .accessibilityAddTraits(.isHeader)
            Text("Connect to the same Wi-Fi as the host. On a phone with mobile data, stay connected to the host’s hotspot.")
            if DataScannerViewController.isSupported {
                Button("Scan invitation") { Task { await scan() } }.buttonStyle(GameButtonStyle())
            }
            if let scanError { Text(scanError).font(Design.Typeface.strong).foregroundColor(Design.Palette.error) }
            Text(DataScannerViewController.isSupported ? "Or paste an invitation" : "Paste an invitation").font(Design.Typeface.strong)
            TextField("here-play invitation", text: $invitationText)
                .accessibilityIdentifier("invitation")
                .textFieldStyle(.plain)
                .padding(.horizontal, Design.Size.space4)
                .frame(minHeight: 56)
                .modifier(PanelModifier(radius: Design.Size.radiusSm))
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.join)
                .onSubmit(join)
            Button("Join", action: join)
                .buttonStyle(GameButtonStyle(primary: false))
                .disabled(invitationText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            PasteButton(payloadType: String.self) { items in
                guard let invitation = items.first else { return }
                invitationText = ""
                guest.join(invitation)
            }
            .accessibilityLabel("Paste invitation")
        }
    }

    private func join() {
        let text = invitationText
        invitationText = ""
        guest.join(text)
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

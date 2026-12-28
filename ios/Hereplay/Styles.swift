import SwiftUI

private struct CompactGameLayout: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    var compactGameLayout: Bool {
        get { self[CompactGameLayout.self] }
        set { self[CompactGameLayout.self] = newValue }
    }
}

/// Big buttons: black for the main action, white for the rest, dashed when unavailable.
struct GameButtonStyle: ButtonStyle {
    var primary = true
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.compactGameLayout) private var compact

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: Design.Size.radiusMd)
        let filled = primary && isEnabled
        configuration.label
            .font(compact ? .custom("ArchivoBlack-Regular", size: 18, relativeTo: .headline) : Design.Typeface.button)
            .multilineTextAlignment(.center)
            .foregroundColor(filled ? Design.Palette.onInk : Design.Palette.ink)
            .padding(.horizontal, Design.Size.space4)
            .padding(.vertical, compact ? Design.Size.space2 : Design.Size.space3)
            .frame(maxWidth: .infinity, minHeight: compact ? Design.Size.tapMin : Design.Size.buttonHeight)
            .background(shape.fill(background))
            .overlay(shape.strokeBorder(Design.Palette.ink, style: outline))
            .contentShape(shape)
            .opacity(configuration.isPressed ? 0.8 : 1)
    }

    private var background: Color {
        guard isEnabled else { return .clear }
        return primary ? Design.Palette.ink : Design.Palette.surface
    }

    private var outline: StrokeStyle {
        isEnabled
            ? StrokeStyle(lineWidth: Design.Size.stroke)
            : StrokeStyle(lineWidth: Design.Size.strokeThin, dash: [6, 4])
    }
}

/// A white box with a black outline.
struct PanelModifier: ViewModifier {
    var lineWidth: CGFloat = Design.Size.strokeThin
    var radius: CGFloat = Design.Size.radiusMd

    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius)
        content
            .background(shape.fill(Design.Palette.surface))
            .overlay(shape.strokeBorder(Design.Palette.ink, lineWidth: lineWidth))
    }
}

/// The logo at header size. The pin has one pip below 48 points. The full artwork is in design/logo.
struct Wordmark: View {
    var body: some View {
        HStack(spacing: Design.Size.space2) {
            ZStack {
                PinShape().fill(Design.Palette.surface)
                PinShape().stroke(Design.Palette.ink, style: StrokeStyle(lineWidth: 3.2, lineJoin: .round))
                Circle().fill(Design.Palette.ink).frame(width: 10, height: 10)
            }
            .frame(width: 24, height: 24)
            .offset(y: -2)
            // The turned die and its outline are wider than the square it is drawn from.
            .frame(width: 30, height: 32)
            .accessibilityHidden(true)
            Text("here-play").font(Design.Typeface.section)
        }
    }
}

/// A die turned on its corner, with that corner left sharp so it points at the table.
private struct PinShape: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: -9, y: -40))
        path.addLine(to: CGPoint(x: 9, y: -40))
        path.addArc(center: CGPoint(x: 9, y: -9), radius: 31, startAngle: .degrees(-90), endAngle: .degrees(0), clockwise: false)
        path.addLine(to: CGPoint(x: 40, y: 40))
        path.addLine(to: CGPoint(x: -9, y: 40))
        path.addArc(center: CGPoint(x: -9, y: 9), radius: 31, startAngle: .degrees(90), endAngle: .degrees(180), clockwise: false)
        path.addLine(to: CGPoint(x: -40, y: -9))
        path.addArc(center: CGPoint(x: -9, y: -9), radius: 31, startAngle: .degrees(180), endAngle: .degrees(270), clockwise: false)
        path.closeSubpath()
        let scale = min(rect.width, rect.height) / 80
        return path.applying(CGAffineTransform(translationX: rect.midX, y: rect.midY)
            .scaledBy(x: scale, y: scale)
            .rotated(by: .pi / 4))
    }
}

struct DieFace: View {
    let value: Int
    @Environment(\.compactGameLayout) private var compact

    private static let pips: [Int: [CGPoint]] = [
        1: [CGPoint(x: 50, y: 50)],
        2: [CGPoint(x: 28, y: 28), CGPoint(x: 72, y: 72)],
        3: [CGPoint(x: 28, y: 28), CGPoint(x: 50, y: 50), CGPoint(x: 72, y: 72)],
        4: [CGPoint(x: 28, y: 28), CGPoint(x: 72, y: 28), CGPoint(x: 28, y: 72), CGPoint(x: 72, y: 72)],
        5: [CGPoint(x: 28, y: 28), CGPoint(x: 72, y: 28), CGPoint(x: 50, y: 50),
            CGPoint(x: 28, y: 72), CGPoint(x: 72, y: 72)],
        6: [CGPoint(x: 28, y: 26), CGPoint(x: 72, y: 26), CGPoint(x: 28, y: 50),
            CGPoint(x: 72, y: 50), CGPoint(x: 28, y: 74), CGPoint(x: 72, y: 74)],
    ]

    var body: some View {
        GeometryReader { geometry in
            let side = min(geometry.size.width, geometry.size.height)
            let shape = RoundedRectangle(cornerRadius: side * 0.18)
            ZStack {
                shape.fill(Design.Palette.surface)
                shape.strokeBorder(Design.Palette.ink, lineWidth: side * 0.05)
                ForEach(Array((Self.pips[value] ?? []).enumerated()), id: \.offset) { _, pip in
                    Circle()
                        .fill(Design.Palette.ink)
                        .frame(width: side * 0.18, height: side * 0.18)
                        .position(x: side * pip.x / 100, y: side * pip.y / 100)
                }
            }
            .frame(width: side, height: side)
        }
        .aspectRatio(1, contentMode: .fit)
        .frame(minWidth: compact ? 64 : 96, maxWidth: compact ? 108 : 160)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Rolled \(value)")
    }
}

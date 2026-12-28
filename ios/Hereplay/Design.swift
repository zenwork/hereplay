// here-play — generated from design/tokens.json
import SwiftUI

enum Design {
    /// The color behind a screen: gray for the app, one bold color per game.
    enum Theme: String, CaseIterable {
        case app, yellow, blue, pink, green, orange, lilac

        var ground: Color {
            switch self {
            case .app: return Color(.sRGB, red: 238 / 255, green: 238 / 255, blue: 240 / 255)
            case .yellow: return Color(.sRGB, red: 255 / 255, green: 203 / 255, blue: 31 / 255)
            case .blue: return Color(.sRGB, red: 141 / 255, green: 182 / 255, blue: 255 / 255)
            case .pink: return Color(.sRGB, red: 255 / 255, green: 159 / 255, blue: 196 / 255)
            case .green: return Color(.sRGB, red: 127 / 255, green: 216 / 255, blue: 160 / 255)
            case .orange: return Color(.sRGB, red: 255 / 255, green: 154 / 255, blue: 92 / 255)
            case .lilac: return Color(.sRGB, red: 195 / 255, green: 166 / 255, blue: 255 / 255)
            }
        }
    }

    enum Palette {
        static let ink = Color(.sRGB, red: 21 / 255, green: 19 / 255, blue: 15 / 255)
        static let surface = Color(.sRGB, red: 255 / 255, green: 255 / 255, blue: 255 / 255)
        static let onInk = Color(.sRGB, red: 255 / 255, green: 255 / 255, blue: 255 / 255)
        static let inkMuted = Color(.sRGB, red: 91 / 255, green: 88 / 255, blue: 80 / 255)
        static let error = Color(.sRGB, red: 163 / 255, green: 22 / 255, blue: 26 / 255)
    }

    enum Size {
        static let space1: CGFloat = 4
        static let space2: CGFloat = 8
        static let space3: CGFloat = 12
        static let space4: CGFloat = 16
        static let space5: CGFloat = 20
        static let space6: CGFloat = 28
        static let space7: CGFloat = 48
        static let radiusSm: CGFloat = 12
        static let radiusMd: CGFloat = 20
        static let radiusLg: CGFloat = 28
        static let radiusPill: CGFloat = 999
        static let stroke: CGFloat = 4
        static let strokeThin: CGFloat = 2
        static let tapMin: CGFloat = 48
        static let buttonHeight: CGFloat = 72
        static let playerWidth: CGFloat = 460
    }

    enum Typeface {
        static let display = Font.custom("ArchivoBlack-Regular", size: 56, relativeTo: .largeTitle)
        static let title = Font.custom("ArchivoBlack-Regular", size: 36, relativeTo: .largeTitle)
        static let section = Font.custom("ArchivoBlack-Regular", size: 24, relativeTo: .title2)
        static let total = Font.custom("ArchivoBlack-Regular", size: 112, relativeTo: .largeTitle)
        static let card = Font.custom("ArchivoBlack-Regular", size: 72, relativeTo: .largeTitle)
        static let score = Font.custom("ArchivoBlack-Regular", size: 34, relativeTo: .title)
        static let scoreSmall = Font.custom("ArchivoBlack-Regular", size: 24, relativeTo: .title3)
        static let button = Font.custom("ArchivoBlack-Regular", size: 24, relativeTo: .title3)
        static let body = Font.custom("Archivo-Medium", size: 18, relativeTo: .body)
        static let strong = Font.custom("Archivo-Bold", size: 18, relativeTo: .body)
        static let label = Font.custom("Archivo-Bold", size: 15, relativeTo: .subheadline)
        static let code = Font.system(size: 46, weight: .bold, design: .monospaced)
    }
}

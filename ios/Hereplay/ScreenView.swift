import SwiftUI

/// Draws a player screen. It knows only the component vocabulary, never a particular game.
struct ScreenView: View {
    let screen: PlayerScreen
    let action: (String) -> Void
    @Environment(\.compactGameLayout) private var compact
    @Environment(\.dynamicTypeSize) private var typeSize

    private struct Choice {
        let label: String
        let action: String
    }

    var body: some View {
        VStack(alignment: .leading, spacing: compact ? Design.Size.space3 : Design.Size.space4) {
            ForEach(Array(sections.enumerated()), id: \.offset) { _, section in
                view(for: section)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private struct Score {
        let label: String
        let value: Int
    }

    private enum Section {
        case heading(String, first: Bool)
        case text(String, strong: Bool)
        case turn(die: Int, total: Score?)
        case total(Score)
        case rows([Score])
        case scoreboard([Score])
        case button(label: String, action: String, primary: Bool)
        case choices([Choice])
    }

    /// A run of scores is the scoreboard at the end of a screen, one big total on its own, or plain rows.
    private var sections: [Section] {
        var result: [Section] = []
        var hasHeading = false
        var hasButton = false
        var followsHeading = false
        var index = 0
        while index < screen.components.count {
            let component = screen.components[index]
            index += 1
            let wasHeading = followsHeading
            followsHeading = false
            switch component {
            case .heading(let text):
                result.append(.heading(text, first: !hasHeading))
                followsHeading = !hasHeading
                hasHeading = true
            case .text(let text):
                result.append(.text(text, strong: wasHeading))
            case .die(let value):
                result.append(.turn(die: value, total: nil))
            case .button(let label, let id):
                var choices = [Choice(label: label, action: id)]
                while index < screen.components.count, case let .button(label, action) = screen.components[index] {
                    choices.append(Choice(label: label, action: action))
                    index += 1
                }
                if choices.count >= 3 {
                    result.append(.choices(choices))
                    hasButton = true
                } else {
                    for choice in choices {
                        result.append(.button(label: choice.label, action: choice.action, primary: !hasButton))
                        hasButton = true
                    }
                }
            case .score(let label, let value):
                var run = [Score(label: label, value: value)]
                while index < screen.components.count, case let .score(label, value) = screen.components[index] {
                    run.append(Score(label: label, value: value))
                    index += 1
                }
                if index == screen.components.count {
                    result.append(.scoreboard(run))
                } else if run.count > 1 {
                    result.append(.rows(run))
                } else if case let .turn(die, nil)? = result.last {
                    result[result.count - 1] = .turn(die: die, total: run[0])
                } else {
                    result.append(.total(run[0]))
                }
            }
        }
        return result
    }

    @ViewBuilder private func view(for section: Section) -> some View {
        switch section {
        case .heading(let text, let first):
            Text(verbatim: text)
                .font(first ? (compact ? Design.Typeface.title : (text.count <= 12 ? Design.Typeface.display : Design.Typeface.title)) : Design.Typeface.section)
                .minimumScaleFactor(0.6)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
        case .text(let text, let strong):
            Text(verbatim: text)
                .font(strong ? Design.Typeface.strong : Design.Typeface.body)
                .fixedSize(horizontal: false, vertical: true)
        case .turn(let die, let score):
            HStack(spacing: Design.Size.space3) {
                DieFace(value: die)
                Spacer(minLength: 0)
                if let score { total(score, alignment: .trailing) }
            }
            .padding(.vertical, Design.Size.space5)
        case .total(let score):
            total(score, alignment: .leading)
        case .rows(let scores):
            VStack(spacing: 0) {
                ForEach(Array(scores.enumerated()), id: \.offset) { _, score in
                    HStack(alignment: .firstTextBaseline) {
                        Text(verbatim: score.label).font(Design.Typeface.strong)
                        Spacer()
                        Text(score.value, format: .number).font(Design.Typeface.scoreSmall)
                    }
                    .padding(.vertical, Design.Size.space2)
                    .overlay(alignment: .bottom) {
                        Rectangle().fill(Design.Palette.ink).frame(height: Design.Size.strokeThin)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        case .scoreboard(let scores):
            scoreboard(scores)
        case .button(let label, let id, let primary):
            Button { action(id) } label: { Text(verbatim: label) }
                .buttonStyle(GameButtonStyle(primary: primary))
        case .choices(let choices):
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Design.Size.space2),
                                     count: typeSize.isAccessibilitySize ? 1 : 2), spacing: Design.Size.space2) {
                ForEach(Array(choices.enumerated()), id: \.offset) { _, choice in
                    Button { action(choice.action) } label: { Text(verbatim: choice.label) }
                        .buttonStyle(GameButtonStyle(primary: false))
                }
            }
        }
    }

    private func total(_ score: Score, alignment: HorizontalAlignment) -> some View {
        VStack(alignment: alignment, spacing: 0) {
            Text(score.value, format: .number)
                .font(compact ? .custom("ArchivoBlack-Regular", size: 72, relativeTo: .largeTitle) : Design.Typeface.total)
                .lineLimit(1)
                .minimumScaleFactor(0.4)
            Text(verbatim: score.label).font(Design.Typeface.strong)
        }
        .accessibilityElement(children: .combine)
    }

    private func scoreboard(_ scores: [Score]) -> some View {
        let many = scores.count > 3
        let columns = Array(repeating: GridItem(.flexible(), spacing: many ? Design.Size.space6 : Design.Size.space3,
                                                alignment: .leading), count: many ? 2 : scores.count)
        return LazyVGrid(columns: columns, alignment: .leading, spacing: Design.Size.space1) {
            ForEach(Array(scores.enumerated()), id: \.offset) { _, score in
                Group {
                    if many {
                        HStack(alignment: .firstTextBaseline) {
                            Text(verbatim: score.label).font(Design.Typeface.label)
                            Spacer(minLength: Design.Size.space1)
                            Text(score.value, format: .number).font(Design.Typeface.scoreSmall)
                        }
                    } else {
                        VStack(alignment: .leading, spacing: 0) {
                            Text(verbatim: score.label).font(Design.Typeface.label)
                            Text(score.value, format: .number).font(Design.Typeface.score)
                        }
                    }
                }
                .accessibilityElement(children: .combine)
            }
        }
        .foregroundColor(Design.Palette.onInk)
        .padding(.horizontal, Design.Size.space5)
        .padding(.vertical, Design.Size.space4)
        .background(Design.Palette.ink)
    }
}

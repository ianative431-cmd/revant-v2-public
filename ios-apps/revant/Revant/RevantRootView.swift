import SwiftUI

private enum RevantTab: String, CaseIterable, Identifiable {
    case home
    case categories
    case messages
    case cart
    case account

    var id: String { rawValue }

    var title: String {
        switch self {
        case .home: return "Accueil"
        case .categories: return "Catégories"
        case .messages: return "Messages"
        case .cart: return "Panier"
        case .account: return "Compte"
        }
    }

    var symbol: String {
        switch self {
        case .home: return "house"
        case .categories: return "square.grid.2x2"
        case .messages: return "bubble.left.and.bubble.right"
        case .cart: return "bag"
        case .account: return "person.crop.circle"
        }
    }

    var path: String {
        switch self {
        case .home: return "/"
        case .categories: return "/categories"
        case .messages: return "/messages"
        case .cart: return "/panier"
        case .account: return "/compte"
        }
    }
}

struct RevantRootView: View {
    @State private var selectedTab: RevantTab = .home
    @State private var destination: String?
    @State private var navigationID = UUID()
    @State private var appearance: ColorScheme?
    @State private var sitePalette = "lime"

    private var accent: Color {
        switch sitePalette {
        case "brown": return Color(red: 0.455, green: 0.263, blue: 0.176)
        case "gray": return Color(red: 0.286, green: 0.333, blue: 0.384)
        case "sand": return Color(red: 0.525, green: 0.357, blue: 0.031)
        case "mint": return Color(red: 0.090, green: 0.396, blue: 0.267)
        case "beige": return Color(red: 0.439, green: 0.369, blue: 0.286)
        case "terracotta": return Color(red: 0.71, green: 0.255, blue: 0.051)
        case "slate-lilac": return Color(red: 0.412, green: 0.251, blue: 0.776)
        default: return Color(uiColor: .systemGreen)
        }
    }

    private func syncTab(_ path: String) {
        if let tab = RevantTab.allCases.first(where: { $0.path == path }) {
            selectedTab = tab
        } else if path.hasPrefix("/messages/") {
            selectedTab = .messages
        } else if path.hasPrefix("/compte/") || path == "/favoris"
            || path.hasPrefix("/wallet") || path.hasPrefix("/parametres") {
            selectedTab = .account
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Revant")
                        .font(.system(size: 21, weight: .bold, design: .rounded))
                    Text("Acheter · Vendre · Découvrir")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Button(action: RevantPushRegistration.requestPermission) {
                    Image(systemName: "bell.badge")
                        .font(.system(size: 17, weight: .semibold))
                        .frame(width: 42, height: 42)
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Activer les notifications")
                .accessibilityHint("Les alertes de commande et de livraison peuvent être personnalisées dans les réglages de notifications.")
                .background {
                    if #available(iOS 26.0, *) {
                        Circle().fill(.clear).glassEffect(.regular)
                    } else {
                        Circle().fill(.ultraThinMaterial)
                    }
                }
            }
            .padding(.horizontal, 18)
            .padding(.top, 8)
            .padding(.bottom, 10)

            marketplaceNavigation
        }
        .background(Color(uiColor: .systemBackground))
        .preferredColorScheme(appearance)
        .tint(accent)
        .onReceive(RevantNotificationDestination.shared.$path) { path in
            guard let path = path else { return }
            syncTab(path)
            destination = path
            navigationID = UUID()
            DispatchQueue.main.async { RevantNotificationDestination.shared.consume() }
        }

    }

    private var marketplace: some View {
        RevantWebView(path: destination ?? selectedTab.path, navigationID: navigationID, didNavigate: syncTab) { mode, palette in
            appearance = mode == "dark" ? .dark : mode == "light" ? .light : nil
            sitePalette = palette
        }
    }

    @ViewBuilder
    private var marketplaceNavigation: some View {
        if #available(iOS 26.0, *) {
            marketplace
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .safeAreaBar(edge: .bottom, spacing: 0) {
                    tabBar
                }
        } else {
            VStack(spacing: 0) {
                marketplace
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                tabBar
            }
        }
    }

    private var tabBar: some View {
        RevantTabBar(selection: Binding(
            get: { selectedTab },
            set: { tab in
                destination = nil
                selectedTab = tab
                navigationID = UUID()
            }
        ))
            .padding(.horizontal, 14)
            .padding(.top, 8)
            .padding(.bottom, 6)
    }
}

private struct RevantTabBar: View {
    @Binding var selection: RevantTab

    var body: some View {
        HStack(spacing: 4) {
            ForEach(RevantTab.allCases) { tab in
                Button {
                    selection = tab
                } label: {
                    VStack(spacing: 4) {
                        Image(systemName: tab.symbol)
                            .font(.system(size: 18, weight: selection == tab ? .semibold : .regular))
                        Text(tab.title)
                            .font(.caption2.weight(selection == tab ? .semibold : .medium))
                            .lineLimit(1)
                            .minimumScaleFactor(0.75)
                    }
                    .foregroundStyle(selection == tab ? Color.accentColor : Color.secondary)
                    .frame(maxWidth: .infinity)
                    .frame(height: 48)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selection == tab ? .isSelected : [])
            }
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 5)
        .background {
            if #available(iOS 26.0, *) {
                Capsule().fill(.clear).glassEffect(.regular)
            } else {
                Capsule().fill(.ultraThinMaterial)
            }
        }
    }
}

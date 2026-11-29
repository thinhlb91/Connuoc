import SwiftUI

@main
struct ConNuocApp: App {
    @State private var app = AppState()

    init() {
        // iOS 26 (Liquid Glass): thanh tab/điều hướng hệ thống tự vẽ; ép nền đục ở đây làm tiêu đề
        // không hiện và để lại khoảng trống lớn đầu màn hình → chỉ áp cho iOS < 26.
        if #available(iOS 26.0, *) { return }
        let a = UITabBarAppearance()
        a.configureWithOpaqueBackground()
        a.backgroundColor = UIColor(Theme.bg2)
        UITabBar.appearance().standardAppearance = a
        UITabBar.appearance().scrollEdgeAppearance = a
        let n = UINavigationBarAppearance()
        n.configureWithOpaqueBackground()
        n.backgroundColor = UIColor(Theme.bg)
        n.titleTextAttributes = [.foregroundColor: UIColor(Theme.text)]
        n.largeTitleTextAttributes = [.foregroundColor: UIColor(Theme.text)]
        UINavigationBar.appearance().standardAppearance = n
        UINavigationBar.appearance().scrollEdgeAppearance = n
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(app)
                .preferredColorScheme(.dark)
                .tint(Theme.teal)
                .task { await app.boot() }
        }
    }
}

struct RootView: View {
    @Environment(AppState.self) private var app
    @State private var tab = 0
    @Environment(\.scenePhase) private var phase

    var body: some View {
        @Bindable var app = app
        TabView(selection: $tab) {
            ForecastView(tab: $tab)
                .tabItem { Label("Dự báo", systemImage: "chart.bar.fill") }.tag(0)
            SpotsMapView(tab: $tab)
                .tabItem { Label("Bản đồ", systemImage: "map.fill") }.tag(1)
            LensView()
                .tabItem { Label("Ống kính", systemImage: "camera.viewfinder") }.tag(2)
            GuideView()
                .tabItem { Label("Cẩm nang", systemImage: "fish.fill") }.tag(3)
        }
        .overlay {
            if app.loading {
                ZStack {
                    Color.black.opacity(0.45).ignoresSafeArea()
                    VStack(spacing: 14) {
                        ProgressView().controlSize(.large)
                        Text(app.loadingText).font(.subheadline).foregroundStyle(Theme.text)
                    }
                    .padding(24).background(Theme.card, in: RoundedRectangle(cornerRadius: 20))
                }
                .transition(.opacity)
            }
        }
        .overlay(alignment: .bottom) {
            if let m = app.message {
                Text(m).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                    .padding(.horizontal, 16).padding(.vertical, 12)
                    .background(Theme.card2, in: Capsule())
                    .padding(.bottom, 70)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .task(id: m) {
                        try? await Task.sleep(for: .seconds(2.4))
                        withAnimation { app.message = nil }
                    }
            }
        }
        .animation(.easeOut(duration: 0.2), value: app.loading)
        .animation(.spring(duration: 0.3), value: app.message)
        .onChange(of: phase) { _, p in
            // quay lại app sau lâu: cập nhật dữ liệu
            guard p == .active else { return }
            Task {
                // quay lại app (vd: vừa đi câu về): xem bạn đang ở đâu trước, rồi mới làm mới dữ liệu
                let before = app.place
                await app.locateMe()
                if app.place == before, let t = app.lastUpdate, Date().timeIntervalSince(t) > 600 { await app.refresh(quiet: true) }
            }
        }
    }
}

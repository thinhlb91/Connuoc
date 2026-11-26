// App "Hồ Sơ Con Nước" – biến tín hiệu môi trường rời rạc thành hồ sơ có nguồn gốc, bản đồ ngữ cảnh và việc cần xác minh.
// 5 tab: Hôm nay · Sự kiện · Bản đồ · Hồ sơ · Thêm (theo dõi, cảnh báo, số đo, trạm, duyệt, minh bạch, cài đặt).
import SwiftUI

@main
struct HoSoApp: App {
    @StateObject private var app = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(app)
                .tint(Theme.accent)
        }
    }
}

enum AppTab: Hashable {
    case today, events, map, cases, more
}

struct RootView: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        TabView(selection: $app.tab) {
            NavigationStack { OverviewView() }
                .tabItem { Label("Hôm nay", systemImage: "sun.horizon") }
                .tag(AppTab.today)
            NavigationStack { EventsView() }
                .tabItem { Label("Sự kiện", systemImage: "newspaper") }
                .tag(AppTab.events)
            NavigationStack { MapScreen() }
                .tabItem { Label("Bản đồ", systemImage: "map") }
                .tag(AppTab.map)
            NavigationStack { CasesView() }
                .tabItem { Label("Hồ sơ", systemImage: "folder") }
                .tag(AppTab.cases)
            NavigationStack { MoreView() }
                .tabItem { Label("Thêm", systemImage: "ellipsis.circle") }
                .tag(AppTab.more)
                .badge(app.unreadAlerts)
        }
        .onAppear { app.location.start() }
    }
}

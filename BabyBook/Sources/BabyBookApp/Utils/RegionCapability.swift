import Foundation

/// 区域能力开关：按 App 当前显示语言判断是否展示某些仅面向中国大陆的功能。
///
/// 说明：
/// - 工程 developmentRegion = en，knownRegions = (en, Base, zh-Hans)。
/// - `Bundle.main.preferredLocalizations.first` 返回 App 实际渲染所用的语言：
///   中文用户为 zh-Hans；英文及其他语言用户回退为 en。
/// - 因此「是否 zh 开头」即可稳定区分中英文环境，非中文环境一律隐藏。
enum RegionCapability {
    /// 当前是否为中文环境。
    ///
    /// `Bundle.main.preferredLocalizations.first` 返回 App 实际渲染所用的语言：
    /// 中文用户为 zh-Hans；英文及其他语言用户回退为 en。
    /// 因此「是否 zh 开头」即可稳定区分中英文环境。
    static var isChinese: Bool {
        Bundle.main.preferredLocalizations.first?.hasPrefix("zh") ?? false
    }

    /// 是否展示「获取实体书」入口。
    ///
    /// 实体书仅支持中国大陆邮寄，且微店下单、填写地址、客服沟通、物流全为中文链路，
    /// 海外（非中文）用户点了也无法完成，故非中文环境整体隐藏该入口。
    /// 后续若支持海外印刷，仅需修改此处判断。
    static var showsPhysicalBook: Bool {
        isChinese
    }
}

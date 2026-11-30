import { AppLink } from "../lib/router";
import { APP_VERSION } from "../lib/app-version";
import { CURRENT_BUILD_VERSION } from "../lib/current-release";
import { FRIENDLY_READING_VERSION } from "../lib/app-feedback-context";
import "./personal-page.css";

export function PersonalPage() {
  return <div className="page personal-page">
    <h1>我的</h1>
    <nav aria-label="个人设置" className="personal-menu">
      <AppLink href="/settings/profile">我的资料</AppLink>
      <AppLink href="/settings/display">显示设置</AppLink>
      <AppLink href="/settings/backup">备份与恢复</AppLink>
      <AppLink href="/help">使用帮助</AppLink>
      <AppLink href="/settings/about">关于哈基米八字</AppLink>
    </nav>
    <details className="personal-extra"><summary>专业工具</summary>
      <nav className="personal-menu" aria-label="专业工具">
        <AppLink href="/settings/diagnostics#settings-rule-packs">排盘规则</AppLink>
        <AppLink href="/compare">命盘对照</AppLink>
        <AppLink href="/knowledge?view=rights">资料与来源</AppLink>
        <AppLink href="/settings/data">完整资料管理</AppLink>
      </nav>
    </details>
    <details className="personal-extra"><summary>开发诊断</summary>
      <AppLink href="/settings/diagnostics">查看版本、日志与技术校验</AppLink>
    </details>
  </div>;
}

export function AboutPage() {
  return <div className="page personal-page">
    <AppLink href="/settings">返回我的</AppLink>
    <h1>关于哈基米八字</h1>
    <dl className="personal-versions">
      <div><dt>阅读版本</dt><dd>{FRIENDLY_READING_VERSION}</dd></div>
      <div><dt>应用版本</dt><dd>{APP_VERSION}</dd></div>
      <div><dt>当前构建</dt><dd>{CURRENT_BUILD_VERSION ?? "开发预览"}</dd></div>
      <div><dt>当前资料地址</dt><dd>{window.location.origin}</dd></div>
    </dl>
    <p>档案保存在这个浏览器的当前地址。换地址或浏览器前，请先保存完整备份。</p>
    <AppLink href="/settings/backup">备份与恢复</AppLink>
  </div>;
}

export function ReadingHelpPage() {
  return <div className="page personal-page">
    <AppLink href="/settings">返回我的</AppLink>
    <h1>使用帮助</h1>
    <section>
      <h2>第一次使用</h2>
      <ol className="personal-steps">
        <li><AppLink href="/new">填写出生资料</AppLink>，核对日期、地点和时间后建立档案。</li>
        <li>读主结论时先看人名和年份。点“看今年重点”可以细看事业、收入或感情。</li>
        <li>选择三年或十年，点“保存这条主走势”，核对人物和时间再确认。</li>
        <li>下次打开<AppLink href="/reports">档案</AppLink>，选择人名，从已保存报告找回当时的内容。</li>
      </ol>
    </section>
    <section id="local-data"><h2>更换浏览器或设备</h2>
      <p>先把完整备份下载到可信位置，核对文件可以打开，再到新设备恢复。</p>
      <AppLink href="/settings/backup">备份与恢复</AppLink>
    </section>
    <section id="recovery"><h2>资料暂时打不开</h2>
      <p>保留浏览器资料，重新打开页面。如果仍然打不开，请查看诊断信息。</p>
      <AppLink href="/settings/diagnostics">查看诊断信息</AppLink>
    </section>
    <AppLink href="/help/reference">更多帮助与专业说明</AppLink>
  </div>;
}

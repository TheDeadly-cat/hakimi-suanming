import { AppLink } from "../lib/router";
import { APP_VERSION } from "../lib/app-version";
import { CURRENT_BUILD_VERSION } from "../lib/current-release";
import { FRIENDLY_READING_VERSION } from "../lib/app-feedback-context";
import { PersonalLocalStatus } from "../components/personal-local-status";
import "./personal-page.css";

export function PersonalPage() {
  return <div className="page personal-page">
    <h1>我的</h1>
    <PersonalLocalStatus />
    <nav aria-label="个人设置" className="personal-menu">
      <AppLink href="/settings/profile">我的资料</AppLink>
      <AppLink href="/settings/display">显示设置</AppLink>
      <AppLink href="/settings/backup">备份与恢复</AppLink>
      <AppLink href="/knowledge?view=library">资料管理与导入</AppLink>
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
        <li>点工作、收入或感情，进入这段解读。点句子里的词，可以对照命盘看依据。</li>
        <li>想保留原文，找到这段解读下的保存按钮，核对姓名和时间后保存。</li>
        <li>下次打开<AppLink href="/reports">我的报告</AppLink>，按名字找到当时保存的原文。</li>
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

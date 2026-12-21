export default function Brand({ href }) {
  const content = (
    <>
      <span className="brand-mark" aria-hidden="true"><span /></span>
      <span className="brand-copy">
        <strong>ARobiX</strong>
        <span>Industrial Vision &amp; Automation</span>
      </span>
    </>
  );

  return href ? <a className="brand" href={href}>{content}</a> : <div className="brand">{content}</div>;
}

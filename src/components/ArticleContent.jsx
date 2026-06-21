import React from 'react';

/** Plain text or simple HTML from the admin editor */
export default function ArticleContent({ content, className }) {
  if (!content || !String(content).trim()) return null;

  const trimmed = String(content).trim();
  if (/<[a-z][\s\S]*>/i.test(trimmed)) {
    return (
      <div
        className={className}
        dangerouslySetInnerHTML={{ __html: trimmed }}
      />
    );
  }

  return (
    <div className={className}>
      {trimmed.split('\n').map((para, i) => (
        para.trim() ? <p key={i}>{para}</p> : null
      ))}
    </div>
  );
}

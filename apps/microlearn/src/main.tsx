import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { i18n, lessonIds, lessons, units } from './content';
import type { Lesson } from './content';
import { markComplete, parseProgress, storageKey as progressStorageKey } from './progress';
import { parseBookmarks, storageKey as bookmarksStorageKey, toggleBookmark } from './bookmarks';
import './styles.css';

type Lang = 'en' | 'zh';

function currentLesson() {
  return location.hash.slice(1);
}

function initialProgress() {
  try {
    return parseProgress(localStorage.getItem(progressStorageKey), lessonIds);
  } catch {
    return [];
  }
}

function initialBookmarks() {
  try {
    return parseBookmarks(localStorage.getItem(bookmarksStorageKey), lessonIds);
  } catch {
    return [];
  }
}

function Course({ completed, bookmarks, lang }: { completed: string[], bookmarks: string[], lang: Lang }) {
  const next = lessons.find(lesson => !completed.includes(lesson.id));
  const t = i18n[lang];
  const savedLessons = lessons.filter(lesson => bookmarks.includes(lesson.id));

  return <>
    <section className="intro" aria-labelledby="course-title">
      <div>
        <p className="category">{t.category}</p>
        <h1 id="course-title">{t.course}</h1>
        <p className="intro-copy">{t.intro}</p>
        {next && <a className="button" href={`#${next.id}`}>{completed.length ? t.continue : t.start} <span aria-hidden="true">→</span></a>}
      </div>
      <div className="course-progress">
        <h2>{t.progress}</h2>
        <p><strong>{completed.length}</strong> / {lessons.length} {t.lessonsComplete}</p>
        <progress aria-label={t.progressLabel} max={lessons.length} value={completed.length} />
      </div>
    </section>
    <section className="saved" aria-label={t.savedLessons}>
      <h2>{t.savedLessons}</h2>
      {savedLessons.length > 0 ? (
        <ol>
          {savedLessons.map(lesson => <li key={lesson.id}>
            <a href={`#${lesson.id}`}>{t.lessonTitle(lesson.title)}</a>
          </li>)}
        </ol>
      ) : (
        <p>{t.emptySaved}</p>
      )}
    </section>
    <section className="units" aria-label={t.unitsLabel}>
      {units.map(unit => <article className="unit" key={unit.id}>
        <header>
          <h2>{t.unitTitle(unit.title)}</h2>
          <p>{t.unitDesc(unit.description)}</p>
        </header>
        <ol>
          {unit.lessons.map(lesson => <li key={lesson.id}>
            <a href={`#${lesson.id}`}>
              <span>{t.lessonTitle(lesson.title)}</span>
              {completed.includes(lesson.id)
                ? <span className="complete" aria-label={t.completed}>✓</span>
                : <span className="arrow" aria-hidden="true">↗</span>}
            </a>
          </li>)}
        </ol>
      </article>)}
    </section>
  </>;
}

function LessonPage({ lesson, onComplete, isCompleted, bookmarks, onToggleBookmark, lang }: { lesson: Lesson; onComplete: (id: string) => void; isCompleted: boolean, bookmarks: string[], onToggleBookmark: () => void, lang: Lang }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const finished = Object.keys(answers).length === lesson.questions.length;
  const score = lesson.questions.filter((question, index) => answers[index] === question.answer).length;
  const next = lessons[lessons.indexOf(lesson) + 1];
  const unit = units.find(item => item.lessons.includes(lesson));
  const t = i18n[lang];
  const isBookmarked = bookmarks.includes(lesson.id);

  return <article className="lesson">
    <div className="lesson-header">
      <a className="back" href="#">{t.backToCourse}</a>
      <button className="bookmark-toggle" aria-pressed={isBookmarked} onClick={onToggleBookmark}>
        {isBookmarked ? t.bookmarked : t.bookmark}
      </button>
    </div>
    <div className="lesson-reading">
      <p className="category">{unit ? t.unitTitle(unit.title) : ''}</p>
      <h1>{t.lessonTitle(lesson.title)} {isCompleted && <span className="complete">✓ {t.completed}</span>}</h1>
      <p>{t.lessonReading(lesson.reading)}</p>
    </div>
    <form onSubmit={event => {
      event.preventDefault();
      if (!finished || submitted) return;
      setSubmitted(true);
      onComplete(lesson.id);
    }}>
      <h2>{t.questionsHeader}</h2>
      {lesson.questions.map((question, index) => <fieldset key={question.prompt}>
        <legend>{t.questionPrompt(question.prompt)}</legend>
        {question.choices.map((choice, answer) => <label className="choice" key={choice}>
          <input type="radio" name={`question-${index}`} checked={answers[index] === answer}
            onChange={() => setAnswers(previous => ({ ...previous, [index]: answer }))} disabled={submitted} />
          {t.questionPrompt(choice)}
        </label>)}
        {answers[index] !== undefined && <p className="feedback" role="status">
          <strong>{answers[index] === question.answer ? t.correctFeedback : t.tryAgainFeedback}</strong> {t.questionPrompt(question.explanation)}
        </p>}
      </fieldset>)}
      {submitted
        ? <div className="result">
          <p role="status"><strong>{t.lessonComplete}</strong> · {t.score(score, lesson.questions.length)}</p>
          {next && <a className="button" href={`#${next.id}`}>{t.nextLesson} <span aria-hidden="true">→</span></a>}
        </div>
        : <button className="button" type="submit" disabled={!finished}>{t.finishLesson}</button>}
    </form>
  </article>;
}

function App() {
  const [active, setActive] = useState(currentLesson);
  const [completed, setCompleted] = useState(initialProgress);
  const [bookmarks, setBookmarks] = useState(initialBookmarks);
  const [storageError, setStorageError] = useState(false);
  const [lang, setLang] = useState<Lang>('en');
  const t = i18n[lang];
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';
    document.title = `${t.brand} — ${t.unitTitle(units[0].title)}`;
  }, [lang, t]);
  useEffect(() => {
    const update = () => {
      setActive(currentLesson());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(progressStorageKey, JSON.stringify({ version: 1, completed }));
    } catch {
      setStorageError(true);
    }
  }, [completed]);

  useEffect(() => {
    try {
      localStorage.setItem(bookmarksStorageKey, JSON.stringify(bookmarks));
    } catch {
      setStorageError(true);
    }
  }, [bookmarks]);

  const lesson = lessons.find(item => item.id === active);
  return <>
    <header className="site-header">
      <div className="layout header-row">
        <a className="brand" href="#"><span aria-hidden="true">M</span> {t.brand}</a>
        <div className="header-actions">
          <select aria-label={t.language} value={lang} onChange={e => setLang(e.target.value === 'zh' ? 'zh' : 'en')}>
            <option value="en" lang="en">English</option>
            <option value="zh" lang="zh-Hans">简体中文</option>
          </select>
          <a className="header-link" href="#">{t.courseOverview}</a>
        </div>
      </div>
    </header>
    <main className="layout">
      {storageError && <p className="notice" role="status">{t.savingError}</p>}
      {lesson
        ? <LessonPage key={lesson.id} lesson={lesson} isCompleted={completed.includes(lesson.id)} onComplete={id => setCompleted(previous => markComplete(previous, id))} bookmarks={bookmarks} onToggleBookmark={() => setBookmarks(previous => toggleBookmark(previous, lesson.id))} lang={lang} />
        : active
          ? <section className="lesson"><h1>{t.lessonNotFound}</h1><a className="back" href="#">{t.backToCourse}</a></section>
          : <Course completed={completed} bookmarks={bookmarks} lang={lang} />}
    </main>
  </>;
}

const container = document.getElementById('root');
if (!container) throw new Error('Missing application root');
createRoot(container).render(<StrictMode><App /></StrictMode>);

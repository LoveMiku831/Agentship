import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { lessonIds, lessons, units } from './content';
import type { Lesson } from './content';
import { markComplete, parseProgress, storageKey, getProgressNote } from './progress';
import './styles.css';

function currentLesson() {
  return location.hash.slice(1);
}

function initialProgress() {
  try {
    return parseProgress(localStorage.getItem(storageKey), lessonIds);
  } catch {
    return [];
  }
}

function Course({ completed }: { completed: string[] }) {
  const next = lessons.find(lesson => !completed.includes(lesson.id));
  return <>
    <section className="intro" aria-labelledby="course-title">
      <div>
        <p className="category">Self-paced course</p>
        <h1 id="course-title">Learn how AI works.</h1>
        <p className="intro-copy">Build a practical understanding of AI in twelve short lessons, from training data to tool-using agents.</p>
        {next && <a className="button" href={`#${next.id}`}>{completed.length ? 'Continue learning' : 'Start first lesson'} <span aria-hidden="true">→</span></a>}
      </div>
      <div className="course-progress">
        <h2>Your progress</h2>
        <p><strong>{getProgressNote(completed.length, lessons.length)}</strong></p>
        <progress aria-label="Course progress" max={lessons.length} value={completed.length} />
      </div>
    </section>
    <section className="units" aria-label="Course units">
      {units.map(unit => <article className="unit" key={unit.id}>
        <header>
          <h2>{unit.title}</h2>
          <p>{unit.description}</p>
        </header>
        <ol>
          {unit.lessons.map(lesson => <li key={lesson.id}>
            <a href={`#${lesson.id}`}>
              <span>{lesson.title}</span>
              {completed.includes(lesson.id)
                ? <span className="complete" aria-label="Completed">✓</span>
                : <span className="arrow" aria-hidden="true">↗</span>}
            </a>
          </li>)}
        </ol>
      </article>)}
    </section>
  </>;
}

function LessonPage({ lesson, onComplete, completed }: { lesson: Lesson; onComplete: (id: string) => void; completed: string[] }) {
  const isCompleted = completed.includes(lesson.id);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const finished = Object.keys(answers).length === lesson.questions.length;
  const score = lesson.questions.filter((question, index) => answers[index] === question.answer).length;
  const next = lessons[lessons.indexOf(lesson) + 1];
  const unit = units.find(item => item.lessons.includes(lesson));

  return <article className="lesson">
    <a className="back" href="#">← Course overview</a>
    <div className="lesson-reading">
      <p className="category">{unit?.title}</p>
      <p>{getProgressNote(completed.length, lessons.length)}</p>
      <h1>{lesson.title} {isCompleted && <span className="complete">✓ Completed</span>}</h1>
      <p>{lesson.reading}</p>
    </div>
    <form onSubmit={event => {
      event.preventDefault();
      if (!finished || submitted) return;
      setSubmitted(true);
      onComplete(lesson.id);
    }}>
      <h2>Check your understanding</h2>
      {lesson.questions.map((question, index) => <fieldset key={question.prompt}>
        <legend>{question.prompt}</legend>
        {question.choices.map((choice, answer) => <label className="choice" key={choice}>
          <input type="radio" name={`question-${index}`} checked={answers[index] === answer}
            onChange={() => setAnswers(previous => ({ ...previous, [index]: answer }))} disabled={submitted} />
          {choice}
        </label>)}
        {answers[index] !== undefined && <p className="feedback" role="status">
          <strong>{answers[index] === question.answer ? 'Correct.' : 'Try again.'}</strong> {question.explanation}
        </p>}
      </fieldset>)}
      {submitted
        ? <div className="result">
          <p role="status"><strong>Lesson complete</strong> · {score} of {lesson.questions.length} correct</p>
          {next && <a className="button" href={`#${next.id}`}>Next lesson <span aria-hidden="true">→</span></a>}
        </div>
        : <button className="button" type="submit" disabled={!finished}>Finish lesson</button>}
    </form>
  </article>;
}

function App() {
  const [active, setActive] = useState(currentLesson);
  const [completed, setCompleted] = useState(initialProgress);
  const [storageError, setStorageError] = useState(false);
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
      localStorage.setItem(storageKey, JSON.stringify({ version: 1, completed }));
    } catch {
      setStorageError(true);
    }
  }, [completed]);

  const lesson = lessons.find(item => item.id === active);
  return <>
    <header className="site-header">
      <div className="layout header-row">
        <a className="brand" href="#"><span aria-hidden="true">M</span> MicroLearn AI</a>
        <a className="header-link" href="#">Course overview</a>
      </div>
    </header>
    <main className="layout">
      {storageError && <p className="notice" role="status">This browser could not save your progress.</p>}
      {lesson
        ? <LessonPage key={lesson.id} lesson={lesson} completed={completed} onComplete={id => setCompleted(previous => markComplete(previous, id))} />
        : active
          ? <section className="lesson"><h1>Lesson not found</h1><a className="back" href="#">← Course overview</a></section>
          : <Course completed={completed} />}
    </main>
  </>;
}

const container = document.getElementById('root');
if (!container) throw new Error('Missing application root');
createRoot(container).render(<StrictMode><App /></StrictMode>);

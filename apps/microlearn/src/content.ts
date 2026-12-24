export type Question = { prompt: string; choices: string[]; answer: number; explanation: string };
export type Lesson = { id: string; title: string; reading: string; questions: Question[] };
type Unit = { id: string; title: string; description: string; lessons: Lesson[] };

function question(prompt: string, correct: string, alternate: string, explanation: string, answer = 0): Question {
  return { prompt, choices: answer === 0 ? [correct, alternate] : [alternate, correct], answer, explanation };
}

export const units: Unit[] = [
  {
    id: 'foundations', title: 'Foundations of AI', description: 'Understand what models learn and where they fail.',
    lessons: [
      {
        id: 'patterns', title: 'Learning from examples',
        reading: 'A model can learn patterns from examples and use them on new inputs. A spam filter trained on labeled emails learns which patterns often appear in junk mail. Its value comes from how well it handles messages it has never seen.',
        questions: [
          question('What does a trained model use on new inputs?', 'Patterns learned from examples', 'A complete list of future inputs', 'Learning patterns helps the model generalize.'),
          question('Which example best tests generalization?', 'An email absent from the training set', 'An email used for training', 'A held-out example tests behavior on new data.', 1)
        ]
      },
      {
        id: 'labels', title: 'Training data and labels',
        reading: 'A label records the desired answer for an example, such as the object shown in a photo. In supervised learning, labels guide the model toward a task. Inconsistent labels can teach inconsistent behavior.',
        questions: [
          question('Which item is a label?', 'The category written beside a photo', 'The size of the image file', 'The category records the desired answer.'),
          question('Why review labels before training?', 'Errors can teach the model the wrong behavior', 'Reviews always make training instant', 'A model can learn systematic labeling errors.', 1)
        ]
      },
      {
        id: 'metrics', title: 'Evaluating predictions',
        reading: 'Evaluation measures performance on examples the model did not train on. Accuracy can hide important errors. If almost every email is legitimate, a filter can look accurate by keeping every message while catching zero spam.',
        questions: [
          question('What would expose that filter’s weakness?', 'The fraction of spam messages it catches', 'The total number of email folders', 'Spam recall measures how much spam the filter catches.', 1),
          question('Where should you measure generalization?', 'On held-out examples', 'Only on the training examples', 'Held-out evaluation better reflects performance on new inputs.')
        ]
      },
      {
        id: 'distribution', title: 'When inputs change',
        reading: 'A distribution shift happens when real inputs differ from the examples a model learned from. A photo classifier trained in sunshine may struggle after dark. Evaluate with examples from actual operating conditions.',
        questions: [
          question('Which change may cause a distribution shift?', 'Moving from daylight photos to night photos', 'Renaming a display button', 'Lighting changes the signals available to the classifier.', 1),
          question('What should you collect to investigate?', 'Representative night photos', 'Identical copies of old daylight photos', 'New examples let you measure the shift directly.')
        ]
      }
    ]
  },
  {
    id: 'language', title: 'Language models', description: 'Work with tokens, prompts and generated answers.',
    lessons: [
      {
        id: 'tokens', title: 'Tokens and context',
        reading: 'A language model processes units called tokens. A token may represent a word, part of a word, or punctuation. A context window limits the input and output tokens the model can handle in a request.',
        questions: [
          question('Can part of a word be a token?', 'Yes', 'No', 'Tokenizers often split longer words into pieces.'),
          question('What happens as a prompt grows?', 'It may take up more of the context window', 'Its token count always stays fixed', 'More input can leave less room for the response.', 1)
        ]
      },
      {
        id: 'prompts', title: 'Writing a clear prompt',
        reading: 'A clear prompt states what you want, supplies relevant context and specifies the output format. A short example can clarify a format when the instruction alone is ambiguous.',
        questions: [
          question('Which request gives a clear output format?', 'Summarize this in three bullet points', 'Do something with this', 'The requested structure makes the result easier to check.', 1),
          question('What helps when a format is ambiguous?', 'A short valid example', 'Unrelated background text', 'An example demonstrates the intended structure.')
        ]
      },
      {
        id: 'grounding', title: 'Grounding an answer',
        reading: 'Ground a task by supplying relevant source material and asking the model to identify evidence. This lets you compare the output with the source. Fluent wording by itself does not establish that a claim is correct.',
        questions: [
          question('What helps verify a summary?', 'Comparing its claims with the source', 'Counting the adjectives it uses', 'Traceable claims make verification easier.', 1),
          question('What should the model do when evidence is missing?', 'Say the source does not establish the claim', 'Invent the most likely source', 'Calling out missing evidence helps the reader judge reliability.')
        ]
      },
      {
        id: 'structured', title: 'Structured output',
        reading: 'A schema describes the fields and value types an application expects. Validate generated data before using it. Schema validation can check that a date field is a string while leaving factual accuracy to a separate check.',
        questions: [
          question('What can schema validation check?', 'Whether a required field exists', 'Whether every claim is true', 'A schema checks the shape and types of data.'),
          question('What else may a generated report need?', 'A check against its source data', 'A second copy of the same schema', 'Valid JSON can still contain inaccurate values.', 1)
        ]
      }
    ]
  },
  {
    id: 'agents', title: 'Tool-using agents', description: 'Design small workflows with verifiable outcomes.',
    lessons: [
      {
        id: 'tools', title: 'Purpose-built tools',
        reading: 'A tool gives a model access to a specific capability. An application defines the tool and validates the model’s requested inputs. The application stays responsible for checking permissions and executing the operation.',
        questions: [
          question('Who validates the requested tool inputs?', 'The application', 'The tool name itself', 'The application controls what the tool can do.', 1),
          question('Which tool fits a read-only inventory task?', 'Look up inventory by item ID', 'Delete every inventory entry', 'A focused read tool matches the task and limits side effects.')
        ]
      },
      {
        id: 'gates', title: 'Verification gates',
        reading: 'A verification gate checks a candidate result against explicit criteria. Tests can check behavior and type checks can catch integration mistakes. A human review can still judge whether the result solves the original problem.',
        questions: [
          question('What should a progress feature test?', 'Progress persists after a refresh', 'The source file contains a long comment', 'Refreshing exercises the behavior the user needs.'),
          question('When should a verified candidate be reviewed?', 'Before publishing changes that require approval', 'Only after making changes public', 'Review preserves human control over deployment.', 1)
        ]
      },
      {
        id: 'retries', title: 'Bounded retries',
        reading: 'Retries can help when a failure is temporary or repairable. Record the failure, set a maximum number of attempts and verify again after each change. Use a stable operation identifier when repeating an action that creates something.',
        questions: [
          question('Why reuse an operation identifier?', 'To prevent duplicate side effects', 'To guarantee every attempt succeeds', 'A stable ID lets the system recognize work it already did.', 1),
          question('What needs a retry limit?', 'A repair loop after a failing test', 'A static lesson heading', 'A limit keeps a failing workflow from running indefinitely.')
        ]
      },
      {
        id: 'costs', title: 'Budgets and observability',
        reading: 'Record enough information to explain what ran, whether it worked and what it cost. Reserve budget before starting paid work. If actual use is missing, keep the estimate visible until it can be reconciled.',
        questions: [
          question('When should you check available budget?', 'Before beginning a paid stage', 'Only after launching all the requests', 'A preflight check prevents starting work without a reservation.'),
          question('How should you report missing usage?', 'Mark it unknown and retain the reservation', 'Record a confirmed cost of zero', 'Unknown usage may still have incurred expense.', 1)
        ]
      }
    ]
  }
];

export const lessons = units.flatMap(unit => unit.lessons);
export const lessonIds = new Set(lessons.map(lesson => lesson.id));

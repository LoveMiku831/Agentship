export type Question = { prompt: string; choices: string[]; answer: number; explanation: string };
export type Lesson = { id: string; title: string; reading: string; questions: Question[] };
type Unit = { id: string; title: string; description: string; lessons: Lesson[] };

export function estimateReadingTime(text: string, lang: 'en' | 'zh'): number {
  if (lang === 'en') {
    const wpm = 200;
    const words = text.trim().split(/\s+/).filter(w => w.length > 0).length;
    return Math.max(1, Math.ceil(words / wpm));
  } else {
    const charsPerMin = 300;
    const chars = text.replace(/\s+/g, '').length;
    return Math.max(1, Math.ceil(chars / charsPerMin));
  }
}

export const i18n = {
  en: {
    language: 'Language',
    progressLabel: 'Course progress',
    unitsLabel: 'Course units',
    completed: 'Completed',
    course: 'Learn how AI works.',
    intro: 'Build a practical understanding of AI in twelve short lessons, from training data to tool-using agents.',
    category: 'Self-paced course',
    continue: 'Continue learning',
    start: 'Start first lesson',
    progress: 'Your progress',
    lessonsComplete: 'lessons complete',
    unitTitle: (title: string) => title,
    unitDesc: (desc: string) => desc,
    lessonTitle: (title: string) => title,
    lessonReading: (reading: string) => reading,
    minRead: (minutes: number) => `${minutes} min read`,
    questionsHeader: 'Check your understanding',
    questionPrompt: (prompt: string) => prompt,
    correctFeedback: 'Correct.',
    tryAgainFeedback: 'Try again.',
    lessonComplete: 'Lesson complete',
    score: (score: number, total: number) => `${score} of ${total} correct`,
    nextLesson: 'Next lesson',
    finishLesson: 'Finish lesson',
    courseOverview: 'Course overview',
    backToCourse: '← Course overview',
    lessonNotFound: 'Lesson not found',
    savingError: 'This browser could not save your progress.',
    brand: 'MicroLearn AI'
  },
  zh: {
    language: '语言',
    progressLabel: '课程进度',
    unitsLabel: '课程单元',
    completed: '已完成',
    course: 'AI 是怎样工作的？',
    intro: '用十二节短课了解 AI 的工作原理，从训练数据到会使用工具的智能体。',
    category: '自主学习课程',
    continue: '继续学习',
    start: '开始第一课',
    progress: '学习进度',
    lessonsComplete: '节课已完成',
    unitTitle: (title: string) => ({
      'AI foundations': '人工智能基础',
      'Language models': '语言模型',
      'Tool-using agents': '会使用工具的智能体'
    }[title] || title),
    unitDesc: (desc: string) => ({
      'Understand what models learn and where they fail.': '了解模型能学到什么，以及哪些情况下容易出错。',
      'Work with tokens, prompts and generated answers.': '认识词元、提示词和模型生成的答案。',
      'Design small workflows with verifiable outcomes.': '设计小型工作流，并验证执行结果。'
    }[desc] || desc),
    lessonTitle: (title: string) => ({
      'Learning from examples': '从示例中学习',
      'Training data and labels': '训练数据与标签',
      'Evaluating predictions': '评估预测',
      'When inputs change': '输入变化时会怎样',
      'Tokens and context': '词元与上下文',
      'Writing a clear prompt': '编写清晰的提示词',
      'Grounding an answer': '让答案有据可查',
      'Structured output': '结构化输出',
      'Purpose-built tools': '专用工具',
      'Verification gates': '验证关卡',
      'Bounded retries': '有限重试',
      'Budgets and observability': '预算与可观测性'
    }[title] || title),
    lessonReading: (reading: string) => ({
      'A model can learn patterns from examples and use them on new inputs. A spam filter trained on labeled emails learns which patterns often appear in junk mail. Its value comes from how well it handles messages it has never seen.': '模型能从示例中学到规律，再用这些规律处理新输入。例如，垃圾邮件过滤器从已标注的邮件中学会识别垃圾邮件的常见特征。衡量它是否有用，关键看它能否识别从未见过的邮件。',
      'A label records the desired answer for an example, such as the object shown in a photo. In supervised learning, labels guide the model toward a task. Inconsistent labels can teach inconsistent behavior.': '标签记录一个示例的预期答案，例如照片里是什么物体。在监督学习中，标签引导模型学习特定任务。标注前后矛盾，模型的表现也可能不一致。',
      'Evaluation measures performance on examples the model did not train on. Accuracy can hide important errors. If almost every email is legitimate, a filter can look accurate by keeping every message while catching zero spam.': '评估要用模型训练时没见过的示例。只看准确率可能忽略严重的问题。例如，假设收到的邮件几乎全是正常邮件，过滤器即使放过每一封垃圾邮件，准确率也可能很高。',
      'A distribution shift happens when real inputs differ from the examples a model learned from. A photo classifier trained in sunshine may struggle after dark. Evaluate with examples from actual operating conditions.': '实际输入与训练样本的分布不同时，就会出现分布偏移。只用日间照片训练的分类器可能很难识别夜间照片。评估时要选取能代表实际使用场景的样本。',
      'A language model processes units called tokens. A token may represent a word, part of a word, or punctuation. A context window limits the input and output tokens the model can handle in a request.': '语言模型以词元（token）为单位处理文本。一个词元可能是一个单词、单词的一部分或一个标点符号。上下文窗口限制了模型在一次请求中能处理的输入和输出词元总数。',
      'A clear prompt states what you want, supplies relevant context and specifies the output format. A short example can clarify a format when the instruction alone is ambiguous.': '清晰的提示词会说明目标、提供相关背景，并指定输出格式。如果文字说明容易引起歧义，可以用一个简短的例子展示所需的格式。',
      'Ground a task by supplying relevant source material and asking the model to identify evidence. This lets you compare the output with the source. Fluent wording by itself does not establish that a claim is correct.': '提供相关资料，并要求模型指出答案的依据。这样就能对照原文核查输出。即使表述流畅，结论也可能有误。',
      'A schema describes the fields and value types an application expects. Validate generated data before using it. Schema validation can check that a date field is a string while leaving factual accuracy to a separate check.': '数据模式（schema）描述应用需要哪些字段和各字段的值类型。使用生成的数据前应先验证它。例如，模式校验能确认日期字段是字符串，日期是否正确还需另行核实。',
      'A tool gives a model access to a specific capability. An application defines the tool and validates the model’s requested inputs. The application stays responsible for checking permissions and executing the operation.': '工具让模型可以调用特定功能。应用负责定义工具、验证模型请求的参数、检查权限并执行操作。',
      'A verification gate checks a candidate result against explicit criteria. Tests can check behavior and type checks can catch integration mistakes. A human review can still judge whether the result solves the original problem.': '验证关卡会按明确的标准检查候选结果。测试可以验证程序行为，类型检查可以发现组件集成时的错误。最后由人来判断结果是否解决了最初的问题。',
      'Retries can help when a failure is temporary or repairable. Record the failure, set a maximum number of attempts and verify again after each change. Use a stable operation identifier when repeating an action that creates something.': '暂时性或可修复的故障适合重试。记录失败原因，设定尝试次数上限，每次修改后重新验证。重复执行创建操作时，沿用同一个操作标识，避免重复创建。',
      'Record enough information to explain what ran, whether it worked and what it cost. Reserve budget before starting paid work. If actual use is missing, keep the estimate visible until it can be reconciled.': '记录执行内容、结果和费用，以便事后核查。开始付费任务前先预留预算。如果缺少实际用量，保留估算值，等拿到数据再核对。'
    }[reading] || reading),
    minRead: (minutes: number) => `预计阅读 ${minutes} 分钟`,
    questionsHeader: '随堂测验',
    questionPrompt: (prompt: string) => ({
      'What does a trained model use on new inputs?': '训练好的模型靠什么处理新输入？',
      'Patterns learned from examples': '从示例中学到的模式',
      'A complete list of future inputs': '未来输入的完整列表',
      'Learning patterns helps the model generalize.': '学习模式有助于模型泛化。',
      'Which example best tests generalization?': '哪个示例最能测试泛化能力？',
      'An email absent from the training set': '训练集中没有的电子邮件',
      'An email used for training': '用于训练的电子邮件',
      'A held-out example tests behavior on new data.': '用未参与训练的示例，才能检验模型处理新数据的能力。',
      'Which item is a label?': '哪一项是标签？',
      'The category written beside a photo': '照片旁边的类别',
      'The size of the image file': '图像文件的大小',
      'The category records the desired answer.': '类别记录期望答案。',
      'Why review labels before training?': '为什么要先审查标签？',
      'Errors can teach the model the wrong behavior': '标注错误会让模型学到错误的规律',
      'Reviews always make training instant': '检查标签总能让训练瞬间完成',
      'A model can learn systematic labeling errors.': '模型也可能学到系统性的标注错误。',
      'What would expose that filter’s weakness?': '什么会暴露该过滤器的弱点？',
      'The fraction of spam messages it catches': '它捕获的垃圾邮件比例',
      'The total number of email folders': '电子邮件文件夹的总数',
      'Spam recall measures how much spam the filter catches.': '垃圾邮件召回率表示被成功拦截的垃圾邮件占全部垃圾邮件的比例。',
      'Where should you measure generalization?': '您应该在哪里衡量泛化能力？',
      'On held-out examples': '在未参与训练的样本上',
      'Only on the training examples': '仅在训练示例上',
      'Held-out evaluation better reflects performance on new inputs.': '在留出的样本上评估，更能反映模型处理新输入的能力。',
      'Which change may cause a distribution shift?': '哪种变化可能会导致分布偏移？',
      'Moving from daylight photos to night photos': '从日光照片变为夜间照片',
      'Renaming a display button': '重命名显示按钮',
      'Lighting changes the signals available to the classifier.': '光照改变了分类器可用的信号。',
      'What should you collect to investigate?': '您应该收集什么进行调查？',
      'Representative night photos': '代表性夜间照片',
      'Identical copies of old daylight photos': '旧日光照片的相同副本',
      'New examples let you measure the shift directly.': '新示例让您可以直接衡量偏移。',
      'Can part of a word be a token?': '一个词元可以只代表单词的一部分吗？',
      'Yes': '是',
      'No': '否',
      'Tokenizers often split longer words into pieces.': '分词器通常将较长的单词分成几部分。',
      'What happens as a prompt grows?': '随着提示词的增长会发生什么？',
      'It may take up more of the context window': '它可能会占用更多的上下文窗口',
      'Its token count always stays fixed': '词元数量始终不变',
      'More input can leave less room for the response.': '更多的输入可能会减少响应的空间。',
      'Which request gives a clear output format?': '哪个请求给出了清晰的输出格式？',
      'Summarize this in three bullet points': '用三个要点总结此内容',
      'Do something with this': '用这个做点什么',
      'The requested structure makes the result easier to check.': '所要求的结构使结果更容易检查。',
      'What helps when a format is ambiguous?': '格式含糊不清时有什么帮助？',
      'A short valid example': '一个简短的有效示例',
      'Unrelated background text': '不相关的背景文本',
      'An example demonstrates the intended structure.': '一个示例演示了预期的结构。',
      'What helps verify a summary?': '什么有助于验证摘要？',
      'Comparing its claims with the source': '将摘要中的说法与原文对照',
      'Counting the adjectives it uses': '计算它使用的形容词',
      'Traceable claims make verification easier.': '能追溯到原文的说法更容易核实。',
      'What should the model do when evidence is missing?': '当证据缺失时，模型应该做什么？',
      'Say the source does not establish the claim': '说明现有资料不足以支持该说法',
      'Invent the most likely source': '编造一个看似可信的来源',
      'Calling out missing evidence helps the reader judge reliability.': '指出缺失的证据有助于读者判断可靠性。',
      'What can schema validation check?': '数据模式校验能检查什么？',
      'Whether a required field exists': '是否存在必填字段',
      'Whether every claim is true': '每个主张是否真实',
      'A schema checks the shape and types of data.': '模式校验可以检查数据的结构和类型。',
      'What else may a generated report need?': '生成的报告还需要什么？',
      'A check against its source data': '针对其源数据的检查',
      'A second copy of the same schema': '相同模式的第二个副本',
      'Valid JSON can still contain inaccurate values.': '格式正确的 JSON 仍可能包含错误的值。',
      'Who validates the requested tool inputs?': '谁验证请求的工具输入？',
      'The application': '应用程序',
      'The tool name itself': '工具名称本身',
      'The application controls what the tool can do.': '应用程序控制工具可以做什么。',
      'Which tool fits a read-only inventory task?': '哪种工具适合只读库存任务？',
      'Look up inventory by item ID': '按商品 ID 查询库存',
      'Delete every inventory entry': '删除每个库存条目',
      'A focused read tool matches the task and limits side effects.': '专用的读取工具匹配任务并限制副作用。',
      'What should a progress feature test?': '进度功能应该测试什么？',
      'Progress persists after a refresh': '刷新后进度保持不变',
      'The source file contains a long comment': '源文件包含长注释',
      'Refreshing exercises the behavior the user needs.': '刷新页面可以验证学习进度是否按预期保留。',
      'When should a verified candidate be reviewed?': '候选改动通过验证后，应该何时进行人工审核？',
      'Before publishing changes that require approval': '在发布需要批准的更改之前',
      'Only after making changes public': '仅在更改公开后',
      'Review preserves human control over deployment.': '审查保留了对部署的人为控制。',
      'Why reuse an operation identifier?': '为什么要重用操作标识符？',
      'To prevent duplicate side effects': '防止重复的副作用',
      'To guarantee every attempt succeeds': '保证每次尝试都成功',
      'A stable ID lets the system recognize work it already did.': '固定的操作 ID 让系统能够识别已经完成的工作。',
      'What needs a retry limit?': '什么需要重试限制？',
      'A repair loop after a failing test': '测试失败后的修复循环',
      'A static lesson heading': '静态课程标题',
      'A limit keeps a failing workflow from running indefinitely.': '限制防止失败的工作流程无限期运行。',
      'When should you check available budget?': '您应该何时检查可用预算？',
      'Before beginning a paid stage': '在开始付费阶段之前',
      'Only after launching all the requests': '仅在启动所有请求后',
      'A preflight check prevents starting work without a reservation.': '预检可以防止在未预留预算时启动任务。',
      'How should you report missing usage?': '缺少用量数据时应如何记录？',
      'Mark it unknown and retain the reservation': '标记为未知，并保留预算占额',
      'Record a confirmed cost of zero': '将实际费用记为零',
      'Unknown usage may still have incurred expense.': '即使用量未知，也可能已经产生了费用。'
    }[prompt] || prompt),
    correctFeedback: '正确。',
    tryAgainFeedback: '再试一次。',
    lessonComplete: '本课已完成',
    score: (score: number, total: number) => `共 ${total} 道题，答对 ${score} 道`,
    nextLesson: '下一课',
    finishLesson: '完成本课',
    courseOverview: '课程概览',
    backToCourse: '← 课程概览',
    lessonNotFound: '未找到该课时',
    savingError: '此浏览器无法保存您的进度。',
    brand: 'MicroLearn AI'
  }
};

function question(prompt: string, correct: string, alternate: string, explanation: string, answer = 0): Question {
  return { prompt, choices: answer === 0 ? [correct, alternate] : [alternate, correct], answer, explanation };
}

export const units: Unit[] = [
  {
    id: 'foundations', title: 'AI foundations', description: 'Understand what models learn and where they fail.',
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

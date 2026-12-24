export type Question = { prompt: string; choices: string[]; answer: number; explanation: string };
export type Lesson = { id: string; title: string; reading: string; questions: Question[] };
type Unit = { id: string; title: string; description: string; lessons: Lesson[] };

export const i18n = {
  en: {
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
    course: '学习人工智能原理。',
    intro: '在十二节课内建立对人工智能的实用理解，从训练数据到工具使用智能体。',
    category: '自定进度课程',
    continue: '继续学习',
    start: '开始第一课',
    progress: '学习进度',
    lessonsComplete: '节课已完成',
    unitTitle: (title: string) => ({
      'AI foundations': '人工智能基础',
      'Language models': '语言模型',
      'Tool-using agents': '工具使用智能体'
    }[title] || title),
    unitDesc: (desc: string) => ({
      'Understand what models learn and where they fail.': '理解模型学习什么以及在何处失败。',
      'Work with tokens, prompts and generated answers.': '处理标记、提示词和生成的答案。',
      'Design small workflows with verifiable outcomes.': '设计具有可验证结果的小型工作流程。'
    }[desc] || desc),
    lessonTitle: (title: string) => ({
      'Learning from examples': '从示例中学习',
      'Training data and labels': '训练数据与标签',
      'Evaluating predictions': '评估预测',
      'When inputs change': '当输入发生变化时',
      'Tokens and context': '标记与上下文',
      'Writing a clear prompt': '编写清晰的提示词',
      'Grounding an answer': '扎根答案',
      'Structured output': '结构化输出',
      'Purpose-built tools': '专用工具',
      'Verification gates': '验证门',
      'Bounded retries': '有限重试',
      'Budgets and observability': '预算与可观测性'
    }[title] || title),
    lessonReading: (reading: string) => ({
      'A model can learn patterns from examples and use them on new inputs. A spam filter trained on labeled emails learns which patterns often appear in junk mail. Its value comes from how well it handles messages it has never seen.': '模型可以从示例中学习模式并将其用于新输入。在标记电子邮件上训练的垃圾邮件过滤器可以学习垃圾邮件中经常出现的模式。其价值在于它处理从未见过的消息的能力。',
      'A label records the desired answer for an example, such as the object shown in a photo. In supervised learning, labels guide the model toward a task. Inconsistent labels can teach inconsistent behavior.': '标签记录示例的期望答案，例如照片中显示的对象。在监督学习中，标签引导模型完成任务。不一致的标签会导致不一致的行为。',
      'Evaluation measures performance on examples the model did not train on. Accuracy can hide important errors. If almost every email is legitimate, a filter can look accurate by keeping every message while catching zero spam.': '评估衡量模型未训练示例的性能。准确性可能掩盖重要的错误。如果几乎每封电子邮件都是合法的，过滤器可以通过保留所有邮件但捕获零垃圾邮件来显得准确。',
      'A distribution shift happens when real inputs differ from the examples a model learned from. A photo classifier trained in sunshine may struggle after dark. Evaluate with examples from actual operating conditions.': '当真实输入与模型学习的示例不同时，会发生分布偏移。在阳光下训练的照片分类器在黑暗中可能会遇到困难。使用实际操作条件下的示例进行评估。',
      'A language model processes units called tokens. A token may represent a word, part of a word, or punctuation. A context window limits the input and output tokens the model can handle in a request.': '语言模型处理称为标记的单元。一个标记可以表示一个单词、单词的一部分或标点符号。上下文窗口限制了请求中模型可以处理的输入和输出标记。',
      'A clear prompt states what you want, supplies relevant context and specifies the output format. A short example can clarify a format when the instruction alone is ambiguous.': '清晰的提示词说明了您的要求、提供相关上下文并指定输出格式。当指令本身含糊不清时，简短的示例可以澄清格式。',
      'Ground a task by supplying relevant source material and asking the model to identify evidence. This lets you compare the output with the source. Fluent wording by itself does not establish that a claim is correct.': '通过提供相关的源材料并要求模型识别证据来将任务扎根。这使您可以将输出与源进行比较。流利的措辞本身并不能确定声明是正确的。',
      'A schema describes the fields and value types an application expects. Validate generated data before using it. Schema validation can check that a date field is a string while leaving factual accuracy to a separate check.': '模式描述了应用程序期望的字段和值类型。在使用生成的代码之前验证它。模式验证可以检查日期字段是否为字符串，同时将事实准确性留给单独的检查。',
      'A tool gives a model access to a specific capability. An application defines the tool and validates the model’s requested inputs. The application stays responsible for checking permissions and executing the operation.': '工具使模型能够访问特定功能。应用程序定义工具并验证模型请求的输入。应用程序负责检查权限和执行操作。',
      'A verification gate checks a candidate result against explicit criteria. Tests can check behavior and type checks can catch integration mistakes. A human review can still judge whether the result solves the original problem.': '验证门根据明确的标准检查候选结果。测试可以检查行为，类型检查可以捕获集成错误。人工审查仍然可以判断结果是否解决了原始问题。',
      'Retries can help when a failure is temporary or repairable. Record the failure, set a maximum number of attempts and verify again after each change. Use a stable operation identifier when repeating an action that creates something.': '当失败是暂时或可修复的时，重试会有所帮助。记录失败，设置最大尝试次数，并在每次更改后再次验证。在重复创建某项操作时，请使用稳定的操作标识符。',
      'Record enough information to explain what ran, whether it worked and what it cost. Reserve budget before starting paid work. If actual use is missing, keep the estimate visible until it can be reconciled.': '记录足够的信息以解释运行的内容、是否有效以及成本。在开始付费工作之前预留预算。如果缺少实际使用情况，请保持估计值可见，直到可以进行核对。'
    }[reading] || reading),
    questionsHeader: '检查您的理解',
    questionPrompt: (prompt: string) => ({
      'What does a trained model use on new inputs?': '训练有素的模型在新输入上使用什么？',
      'Patterns learned from examples': '从示例中学到的模式',
      'A complete list of future inputs': '未来输入的完整列表',
      'Learning patterns helps the model generalize.': '学习模式有助于模型泛化。',
      'Which example best tests generalization?': '哪个示例最能测试泛化能力？',
      'An email absent from the training set': '训练集中没有的电子邮件',
      'An email used for training': '用于训练的电子邮件',
      'A held-out example tests behavior on new data.': '保留示例测试新数据的行为。',
      'Which item is a label?': '哪一项是标签？',
      'The category written beside a photo': '照片旁边的类别',
      'The size of the image file': '图像文件的大小',
      'The category records the desired answer.': '类别记录期望答案。',
      'Why review labels before training?': '为什么要先审查标签？',
      'Errors can teach the model the wrong behavior': '错误会教模型错误的行​​为',
      'Reviews always make training instant': '审查总是使训练即时',
      'A model can learn systematic labeling errors.': '模型可以学习系统性的标记错误。',
      'What would expose that filter’s weakness?': '什么会暴露该过滤器的弱点？',
      'The fraction of spam messages it catches': '它捕获的垃圾邮件比例',
      'The total number of email folders': '电子邮件文件夹的总数',
      'Spam recall measures how much spam the filter catches.': '垃圾邮件召回率衡量过滤器捕获的垃圾邮件数量。',
      'Where should you measure generalization?': '您应该在哪里衡量泛化能力？',
      'On held-out examples': '在保留示例上',
      'Only on the training examples': '仅在训练示例上',
      'Held-out evaluation better reflects performance on new inputs.': '保留评估更好地反映了新输入的性能。',
      'Which change may cause a distribution shift?': '哪种变化可能会导致分布偏移？',
      'Moving from daylight photos to night photos': '从日光照片变为夜间照片',
      'Renaming a display button': '重命名显示按钮',
      'Lighting changes the signals available to the classifier.': '光照改变了分类器可用的信号。',
      'What should you collect to investigate?': '您应该收集什么进行调查？',
      'Representative night photos': '代表性夜间照片',
      'Identical copies of old daylight photos': '旧日光照片的相同副本',
      'New examples let you measure the shift directly.': '新示例让您可以直接衡量偏移。',
      'Can part of a word be a token?': '单词的一部分可以是标记吗？',
      'Yes': '是',
      'No': '否',
      'Tokenizers often split longer words into pieces.': '分词器通常将较长的单词分成几部分。',
      'What happens as a prompt grows?': '随着提示词的增长会发生什么？',
      'It may take up more of the context window': '它可能会占用更多的上下文窗口',
      'Its token count always stays fixed': '其标记计数始终保持固定',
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
      'Comparing its claims with the source': '将其主张与源进行比较',
      'Counting the adjectives it uses': '计算它使用的形容词',
      'Traceable claims make verification easier.': '可追溯的主张使验证更容易。',
      'What should the model do when evidence is missing?': '当证据缺失时，模型应该做什么？',
      'Say the source does not establish the claim': '说来源没有建立该声明',
      'Invent the most likely source': '发明最可能的来源',
      'Calling out missing evidence helps the reader judge reliability.': '指出缺失的证据有助于读者判断可靠性。',
      'What can schema validation check?': '模式验证可以检查什么？',
      'Whether a required field exists': '是否存在必填字段',
      'Whether every claim is true': '每个主张是否真实',
      'A schema checks the shape and types of data.': '模式检查数据的形状和类型。',
      'What else may a generated report need?': '生成的报告还需要什么？',
      'A check against its source data': '针对其源数据的检查',
      'A second copy of the same schema': '相同模式的第二个副本',
      'Valid JSON can still contain inaccurate values.': '有效的JSON仍然可能包含不准确的值。',
      'Who validates the requested tool inputs?': '谁验证请求的工具输入？',
      'The application': '应用程序',
      'The tool name itself': '工具名称本身',
      'The application controls what the tool can do.': '应用程序控制工具可以做什么。',
      'Which tool fits a read-only inventory task?': '哪种工具适合只读库存任务？',
      'Look up inventory by item ID': '按项目ID查找库存',
      'Delete every inventory entry': '删除每个库存条目',
      'A focused read tool matches the task and limits side effects.': '专用的读取工具匹配任务并限制副作用。',
      'What should a progress feature test?': '进度功能应该测试什么？',
      'Progress persists after a refresh': '刷新后进度保持不变',
      'The source file contains a long comment': '源文件包含长注释',
      'Refreshing exercises the behavior the user needs.': '刷新练习了用户所需的行为。',
      'When should a verified candidate be reviewed?': '验证后的候选人应该何时审查？',
      'Before publishing changes that require approval': '在发布需要批准的更改之前',
      'Only after making changes public': '仅在更改公开后',
      'Review preserves human control over deployment.': '审查保留了对部署的人为控制。',
      'Why reuse an operation identifier?': '为什么要重用操作标识符？',
      'To prevent duplicate side effects': '防止重复的副作用',
      'To guarantee every attempt succeeds': '保证每次尝试都成功',
      'A stable ID lets the system recognize work it already did.': '稳定的ID让系统识别它已经做过的工作。',
      'What needs a retry limit?': '什么需要重试限制？',
      'A repair loop after a failing test': '测试失败后的修复循环',
      'A static lesson heading': '静态课程标题',
      'A limit keeps a failing workflow from running indefinitely.': '限制防止失败的工作流程无限期运行。',
      'When should you check available budget?': '您应该何时检查可用预算？',
      'Before beginning a paid stage': '在开始付费阶段之前',
      'Only after launching all the requests': '仅在启动所有请求后',
      'A preflight check prevents starting work without a reservation.': '预检可防止在没有预订的情况下开始工作。',
      'How should you report missing usage?': '您应该如何报告缺失的使用情况？',
      'Mark it unknown and retain the reservation': '将其标记为未知并保留预订',
      'Record a confirmed cost of zero': '记录确定的零成本',
      'Unknown usage may still have incurred expense.': '未知的使用情况可能仍会产生费用。'
    }[prompt] || prompt),
    correctFeedback: '正确。',
    tryAgainFeedback: '再试一次。',
    lessonComplete: '课程完成',
    score: (score: number, total: number) => `${score} / ${total} 正确`,
    nextLesson: '下一课',
    finishLesson: '完成课程',
    courseOverview: '课程概览',
    backToCourse: '← 课程概览',
    lessonNotFound: '找不到课程',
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

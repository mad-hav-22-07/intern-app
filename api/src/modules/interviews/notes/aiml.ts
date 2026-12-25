import type { QuestionNotes } from './types'

export const NOTES: Record<string, QuestionNotes[]> = {
  'a-fund': [
    {
      answer:
        'Expected squared error = bias² + variance + noise. Bias: how far the average model, over many training sets, is from the truth. Variance: how much the model changes with a new training set. A more flexible model (deeper tree) has lower bias, higher variance. More data lowers variance, not bias. Regularising or bagging lowers variance; regularising adds some bias. High training error, with validation error close to it: bias. Low training error with a big gap: variance. Follow-up: usually not a fault. Dropout or augmentation makes only training harder; the training figure may include an L2 penalty; it is averaged over the epoch while the model was still improving. Otherwise the validation set is easier, too small or leaked. To tell: score the training set again in evaluation mode, without the penalty.',
      strong: ['Names their own model, the setting they changed, and both errors before and after', 'Says which side their model was on and what they did about it'],
      mistakes: ['Calling an overfitted model high bias', 'Only a definition, no model of theirs', '“More data fixes underfitting”', 'Calling lower validation loss overfitting: overfitting is the opposite gap'],
      pushOn: ['Suppose a model’s validation loss is lower than its training loss. What could be happening?', 'Which two numbers told you whether it was bias or variance?', 'Make that model more flexible. What happens to its score on training data, and on new data?', 'Would twice the data have helped that model?'],
      hint: 'Picture training the same model on two different samples of the data. What stays wrong both times, and what changes?',
    },
    {
      answer:
        'To build the new version of one word, the model compares that word with every word in the text, turns the match scores into shares that add up to 1, and takes a mix of the words in those shares. Each word plays three parts, all learnt: what it is looking for (query), what it offers to be matched on (key), and what it passes on (value). Example: in “the trophy didn’t fit in the case because it was too big”, “it” can take most of its mix from “trophy”. Any word reaches any other in one step, however far. The price: comparisons grow with the square of the length. Word order is not seen unless position is added.',
      strong: ['An example sentence, and what one word takes from the others', 'Says what problem it solved: one fixed-size summary of a long input'],
      mistakes: ['“It focuses on the important words” and nothing more: important to which word?', 'Saying query, key and value without saying what they do', 'Thinking the model sees word order by itself', 'Thinking the shares are fixed: they are worked out for each input'],
      pushOn: ['You say it focuses on what matters. How does it decide what matters, for one particular word?', 'What goes wrong if I shuffle the words of the sentence?', 'What happens to the cost if the text is twice as long?'],
      hint: 'Take one short sentence with the word “it”. What does the model need from the other words to know what “it” is?',
    },
    {
      answer:
        'Leakage: training uses something that will not be there, or not yet known, at prediction time. Signs: a score too good for the problem, one feature carrying the model, a large drop on live or later data. Checks, in order: trace each feature to when it is recorded, against the time of the prediction; look for the same row, user or patient on both sides of the split; confirm that the split comes before every fitted step (feature choice, target encoding, scaling, oversampling); split by time if the model predicts the future; drop the top feature and see. Best proof: score fresh data collected after training. Rerunning everything with shuffled labels should give chance level: this catches steps that use the labels, not duplicates or features from the future.',
      strong: ['Starts from the moment of prediction and asks what was known then', 'Names a concrete leak, such as a “discharge date” used to predict an illness'],
      mistakes: ['Confusing leakage with overfitting', '“Cross-validation will catch it”: not if the leaking step runs before the folds', 'Random split on time series, or on several rows per user'],
      pushOn: ['The score is 0.98 and everyone is happy. What do you check first?', 'Features were chosen on the full table, then it was split. Is that a problem, and why?', 'Suppose you find one. How do you show how much it inflated the score?'],
      hint: 'Stand at the moment the model has to predict. Which columns would really be filled in by then?',
    },
  ],
  'a-proj': [
    {
      answer:
        'It depends on the project. Strong: the task and data size in one line; the simplest thing that could work (majority class, linear model, a pretrained model untouched); what that got wrong; which property of the chosen model fixes exactly that; what it cost in data, training time or speed. Follow-up: the baseline by name, both scores on the same test data and metric, and whether the gap is more than luck. At 90% accuracy, chance alone moves a score by about ±4 points on 200 test examples and ±2 on 1,000. Saying that the baseline was nearly as good, or that it was picked to learn, is honest and acceptable if the student knows what it cost.',
      judge: 'Judge the reasoning, not the topic.',
      strong: ['A baseline actually run, with both scores', 'Ties the choice to a feature of the data, and names one drawback', 'Separates own work from the team’s and from pretrained parts'],
      mistakes: ['“It is state of the art” or “it is popular” as the reason', 'A baseline from a paper on other data', 'Accuracy on unbalanced classes without the majority-class score', 'A gap of a point on a tiny test set called better'],
      pushOn: ['What was your baseline, and by how much did you beat it?', 'What would the simplest model have scored, and how do you know?', 'How do you know that gap is not luck from one split?'],
      hint: 'What is the simplest model you could have used, and where exactly did it go wrong on your data?',
    },
    {
      answer:
        'Turn users into load first. Example: 1,00,000 users × 10 requests a day is about 12 a second on average, about 60 at a peak of five times that. At 200 ms each, about 12 are being handled at once. So it may need a few machines, not a new design. Then load-test the current version and find the slowest step. Cheapest changes first: store repeated answers, batch requests, smaller or lower-precision model checked again for accuracy, several copies behind a load balancer, a queue if answers can wait. “Tomorrow” means keeping the model and adding safety: timeouts, limits, a simple fallback, release to a few users first, a way back. Watch delay at the slowest 1%, errors, and whether inputs have drifted.',
      strong: ['Asks or assumes requests per user, and works out the peak', 'Names the one bottleneck of their own model', 'Has a plan for when the model is down or wrong'],
      mistakes: ['Listing Kubernetes, Kafka and microservices with no load worked out', 'Treating users as requests at the same moment', 'Retraining a bigger model, when the question is serving', 'Making the model smaller without checking accuracy again'],
      pushOn: ['How many requests a second is that at the busiest hour?', 'What breaks first in what you have today, and how would you find out?', 'The model server is down for ten minutes. What does the user see?'],
      hint: 'A hundred thousand users do not all click at once. What would you need to know to get requests per second?',
    },
  ],
  'a-code': [
    {
      answer:
        'Count with a hash map: O(n) on average. Let m be the number of different values, m ≤ n. Then either: (1) Min-heap of (count, value): push each, and when the size passes k remove the smallest. O(n + m log k) time, O(m) space. (2) Buckets: list i holds the values that occur i times, i from 1 to n; read from n down until k are taken. O(n) time and space, whatever k is. Quickselect also works: O(n) on average. Sorting the counts is O(n log n) when most values differ, so it misses the target. Check: [1,1,1,2,2,3], k=2 gives 1 and 2.',
      judge: 'Accept clear code or steps in any language. Don’t claim to have run it.',
      strong: ['Asks about ties, k above the number of different values, and order of the result', 'Says why the heap is a min-heap', 'Says when buckets beat the heap'],
      mistakes: ['Sorting the counts and calling it O(n)', 'A max-heap cut to size k: it throws away the most frequent', 'Heap ordered by value instead of count', 'Stopping one bucket short: a value can occur n times'],
      pushOn: ['Is that still better than n log n if every element is different and k is close to n?', 'Which element sits at the top of your heap, and why that one?', 'What do you return if two elements tie for the last place?'],
      hint: 'Once you have the counts, you need k of them, not all of them in order. What can you avoid doing?',
    },
    {
      answer:
        'First: is it NaN, rising, bouncing or flat? Then test in order. 1. Look at a few inputs with their labels, as the model gets them. 2. Loss at the start: for 10 balanced classes about ln 10 = 2.3. 3. Train on one small batch. If the loss does not go near zero, the bug is in the loop or model: gradients not cleared, wrong sign, frozen or missing parameters, softmax applied twice (with 10 classes the loss then can’t go under about 1.46). 4. If it does, suspect the data or the settings: labels out of line with inputs, inputs not scaled, learning rate (try 10 times lower and higher). 5. Check gradient sizes per layer. Change one thing at a time. Misaligned labels can still pass step 3: a network can memorise a batch.',
      strong: ['Splits by symptom before touching anything', 'Overfits one batch early', 'Gives a reason for the order: cheap and likely first'],
      mistakes: ['“Tune the hyperparameters” or “train longer” as the first move', 'A list of causes with no test for each', 'Mixing this up with overfitting'],
      pushOn: ['The loss is flat from the first step. What is your first test, and what does each result tell you?', 'You can overfit one batch perfectly, but the full run still fails. What is left?', 'What should the loss be before any training, with ten classes?'],
      hint: 'What is the smallest amount of data that this loop must be able to learn, if nothing is broken?',
    },
  ],
}

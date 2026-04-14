export type TopicOption = { id: string; name: string; category?: { name: string } };
export type TagRow = { id: string; name: string };

export type QuestionRow = {
  id: string;
  topicId: string;
  type: string;
  content: string;
  difficulty: string;
  topic?: TopicOption;
  questionTags?: { tag: TagRow }[];
};

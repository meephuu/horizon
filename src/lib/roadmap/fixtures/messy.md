# Roadmap

How this file works (Horizon reads it):

```markdown
## Milestone {#m1 status:active}
- [ ] Example task {#t9}
```

<!--
- [ ] a commented-out task
## not a milestone
-->

## Thesis draft {#m1 status:active due:2027-03-01 owner:me}

Some notes about this milestone, written by hand.

### Reading

* [X] Read the RAG survey {#t1 tags:reading,rag estimate:3h}
- [ ] Write chapter 2 {#t2 priority:high}
    Focus on retrieval quality.

    Second paragraph of the description.
    - [x] Outline
    - [ ] Related work
        - [ ] Dense retrievers
        - [x] BM25 baseline
    - [ ] Experiments
- [-] Old idea we dropped
- [ ] Prompt with {name} placeholder
- [ ] New task Claude added without an ID   
	- [ ] tab-indented subtask

Paragraph between tasks.

- [ ] After the paragraph {#t3 due:2027-02-10}

## Later

- [ ] Defend {#t4}

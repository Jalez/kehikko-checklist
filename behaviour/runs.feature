@UC-CHECKLIST-16
Feature: What ran, as automatic items
  A module that runs things publishes its results in the project. The newest run of each label on a ref is one
  item, ticked while it passed. The person can hide one; nobody ticks one by hand.

  Scenario: The newest run decides, and a person can hide it and show it again
    Given a run of "bun test" for "!44" passed
    And a later run of "bun test" for "!44" failed
    And a build "vite build" for "!44" passed
    When the person picks "!44"
    Then the automatic items for "!44" read "Tests pass: bun test: Failed, Passes: vite build: Passed"
    When the person hides "bun test" on "!44"
    Then the automatic items for "!44" read "Passes: vite build: Passed"
    When the person shows "bun test" on "!44" again
    Then the automatic items for "!44" read "Tests pass: bun test: Failed, Passes: vite build: Passed"

  Scenario: An agent reads them marked automatic
    Given the person made the standing checklist "MR standards" for merge requests
    And a run of "bun test" for "!44" passed
    When the agent reads the checklists for the merge request "!44"
    Then the agent reads "Tests pass: bun test"
    And the agent reads "automatic"

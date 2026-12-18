Feature: What is in front of the person
  The page shows the checklists for what the person picked, and only those: never a list of items to choose from,
  never a guess at what kind an item is.

  @UC-CHECKLIST-7
  Scenario: Nothing picked, nothing shown
    Given the person made the standing checklist "Issue standards" for issues
    When the person picks nothing
    Then the page shows no checklist
    And the page offers no item to choose from

  @UC-CHECKLIST-9
  Scenario: An item the tracker has not read is not guessed at
    Given the person made the standing checklist "Issue standards" for issues
    When the person picks "gh#41"
    Then the page shows no checklist
    And the page says the tracker has not said what kind "gh#41" is


  @UC-CHECKLIST-37
  Scenario: A GitLab task reads the list for tasks, not the one for issues
    Given the person made the standing checklist "Issue standards" for issues
    And the person made the standing checklist "Task standards" for tasks
    And the tracker reads "#12" as a GitLab task
    When the person picks "#12"
    Then the page shows "Task standards" for "#12"
    And the page says "#12" uses "Task standards"

  @UC-CHECKLIST-10
  Scenario: The item says the angle it is read from, the person's own role first
    Given the person made the standing checklist "Review standards" for pull requests
    And the tracker reads "gh#9" as a pull request the person reviews
    When the person picks "gh#9"
    Then the page reads "gh#9" as reviewer
    And the page shows "Review standards" for "gh#9"
    When the person reads as author
    Then the page reads "gh#9" as author
    And the page shows "Review standards" for "gh#9"

  @UC-CHECKLIST-11
  Scenario: Two items keep two sets of answers
    Given the person made the standing checklist "Issue standards" for issues
    And "Issue standards" has the lines "Reproduced"
    And the tracker reads "gh#105" as an issue
    And the tracker reads "gh#106" as an issue
    When the person ticks "Reproduced" on "Issue standards" for "gh#105"
    And the person picks "gh#106"
    Then "Issue standards" for "gh#106" reads "Reproduced: unchecked"
    When the person picks "gh#105"
    Then "Issue standards" for "gh#105" reads "Reproduced: passed"

  @UC-CHECKLIST-14
  Scenario: A line just for one item is shown under its standard
    Given the person made the standing checklist "Issue standards" for issues
    And "Issue standards" has the lines "Reproduced"
    And the tracker reads "gh#105" as an issue
    When the person adds the line "Ask Ana about the logs" just for "gh#105"
    And the agent adds the line "Check the 2.3 release too" just for "gh#105"
    And the person picks "gh#105"
    Then the page shows "Issue standards, Only for gh#105" for "gh#105"
    And "Only for gh#105" for "gh#105" reads "Ask Ana about the logs: unchecked, Check the 2.3 release too: unchecked"

Feature: Where the lists live, and who may write them
  Everything is kept inside the project Kehikot holds, and only this module's own page writes from a press.

  @UC-CHECKLIST-32
  Scenario: The lists are kept in the project, and the project's .gitignore is left alone
    Given the project is a git repository
    When the person made the one-off checklist "Release prep"
    Then the project holds the checklists under ".kehikot/"
    And the project has no .gitignore

  @UC-CHECKLIST-32
  Scenario: A folder Kehikot does not hold as a project is refused
    When the agent reads every checklist in a folder that is not a project
    Then the agent is refused with "project"

  @UC-CHECKLIST-33
  Scenario: A press that did not come from the page is refused
    When something other than the page asks to make the checklist "Sneaky"
    Then the press is refused with "that press did not come from this app’s own page"
    And the agent reads every checklist
    And the agent does not read "Sneaky"

  @UC-CHECKLIST-36
  Scenario: An agent's answer reaches the page as news
    Given the person made the standing checklist "Issue standards" for issues
    And "Issue standards" has the lines "Reproduced"
    And the page has heard everything so far
    When the agent answers "Reproduced" on "Issue standards" as passed for "gh#105" with the note "seen"
    Then the page hears that an agent answered a line for "gh#105"

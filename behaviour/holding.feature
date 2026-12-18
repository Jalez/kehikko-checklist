Feature: A list held against particular things by hand
  As an exception to the standards, a list can be held against the paper, one of its files or one heading in it, or
  one module's container in one space. It is in front there and nowhere else.

  @UC-CHECKLIST-12
  Scenario: A list held against a chapter is in front of a reader in it, and not in another chapter
    Given the paper of "thesis" has the chapter "chapters/3_methods.tex"
    And the paper of "thesis" has the chapter "chapters/1_introduction.tex"
    And the person made the one-off checklist "Methods owes"
    And the person made the one-off checklist "Thesis owes"
    When the person holds "Methods owes" against the file "chapters/3_methods.tex" of "thesis"
    And the person holds "Thesis owes" against the paper of "thesis"
    And the person reads "chapters/3_methods.tex" of "thesis"
    Then the page shows "Methods owes, Thesis owes"
    When the person reads "chapters/1_introduction.tex" of "thesis"
    Then the page shows "Thesis owes"

  @UC-CHECKLIST-12
  Scenario: A ref held by hand leads, with its own answers
    Given the person made the one-off checklist "Release prep"
    And "Release prep" has the lines "Changelog written"
    When the person holds "Release prep" against "gh#200"
    And the person picks "gh#200"
    Then the page shows "Release prep" for "gh#200"
    When the person picks "gh#201"
    Then the page shows no checklist

  @UC-CHECKLIST-13
  Scenario: A list held against a module's container in a space follows the space
    Given the person made the one-off checklist "How flows are run"
    When the agent holds "How flows are run" against the container of "kehikot.flows" in the space "billing"
    And the person looks at the space "billing" with "kehikot.flows" in front
    Then the page shows "How flows are run"
    When the person looks at the space "shipping" with "kehikot.flows" in front
    Then the page shows no checklist

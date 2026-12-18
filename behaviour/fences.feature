Feature: Checklist opens nothing outside the project
  A list is held against a file or a heading only when it is in the project, and the page's outline offers only files
  in it. A path or an id that climbs out with "..", one that is absolute outside the project, and one that reaches a
  symlink out of it all name nothing, whether the page or an agent sends it. "ELSEWHERE" is a folder beside the
  project that no project holds, and "/OUTSIDE" is its absolute path.

  Background:
    Given a file outside the project, "secret.tex", reads "\section{Not yours}\label{sec:secret}"
    And the paper's folder of "thesis" holds "main.tex" and "chapters/3_methods.tex"
    And ".kehikot/paper/thesis/leak.tex" in the project links to "secret.tex" outside it
    And ".kehikot/paper/thesis/away" in the project links to "." outside it
    And "link.tex" in the project links to "secret.tex" outside it
    And the person made the one-off checklist "Thesis owes"

  @UC-CHECKLIST-38 @UC-CHECKLIST-12
  Scenario: A file in the paper is held, so the refusals below are the fence and not the fixture
    When the agent holds "Thesis owes" against the path "chapters/3_methods.tex" of "thesis"
    Then the agent reads "is now held against"
    And "Thesis owes" is held against one place

  @UC-CHECKLIST-38
  Scenario Outline: An agent cannot hold a list against a path out of the project
    When the agent holds "Thesis owes" against the path "<path>" of "thesis"
    Then the agent is refused with "is not a file this app can open"
    And "Thesis owes" is held against nowhere

    Examples:
      | path                              |
      | ../ELSEWHERE/secret.tex           |
      | ../../../../ELSEWHERE/secret.tex  |
      | chapters/../../ELSEWHERE/secret.tex |
      | /OUTSIDE/secret.tex               |
      | link.tex                          |
      | leak.tex                          |
      | away/secret.tex                   |

  @UC-CHECKLIST-38
  Scenario Outline: An agent cannot hold a list against an id out of the project
    When the agent holds "Thesis owes" against the section "<id>" of "thesis"
    Then the agent is refused with "names no file or heading"
    And "Thesis owes" is held against nowhere

    Examples:
      | id                                       |
      | ..:ELSEWHERE:secret                      |
      | ..:..:..:..:ELSEWHERE:secret#sec:secret  |
      | :etc:hosts                               |
      | link                                     |
      | link#sec:secret                          |
      | leak                                     |
      | away:secret                              |

  @UC-CHECKLIST-38
  Scenario Outline: The person cannot hold a list against an id out of the project
    When the person holds "Thesis owes" against the section "<id>" of "thesis", if the page lets it
    Then the person is refused with "names no file or heading"
    And "Thesis owes" is held against nowhere

    Examples:
      | id                                 |
      | ..:ELSEWHERE:secret                |
      | :etc:hosts                         |
      | link                               |
      | .kehikot:paper:thesis:leak         |
      | .kehikot:paper:thesis:away:secret  |

  @UC-CHECKLIST-38 @UC-CHECKLIST-12
  Scenario Outline: The page's outline of the paper does not offer a file that links out of the project
    Given "<link>" in the project links to "secret.tex" outside it
    When the person opens the outline of ".kehikot/paper/thesis/main.tex"
    Then the outline offers "main.tex"
    And the outline offers "3_methods.tex"
    And the outline does not offer "secret.tex"

    Examples:
      | link                                    |
      | .kehikot/paper/thesis/toplink.tex       |
      | .kehikot/paper/thesis/chapters/link.tex |

  @UC-CHECKLIST-38
  Scenario Outline: The page offers no outline of a document out of the project
    When the person opens the outline of "<path>"
    Then the outline offers nothing

    Examples:
      | path                                        |
      | /OUTSIDE/secret.tex                         |
      | .kehikot/paper/thesis/leak.tex              |
      | .kehikot/paper/thesis/away/secret.tex       |
      | .kehikot/paper/thesis/../../../../ELSEWHERE/secret.tex |

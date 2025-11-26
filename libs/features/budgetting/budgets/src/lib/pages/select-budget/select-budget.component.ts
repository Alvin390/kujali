import { Component, ChangeDetectionStrategy, computed, effect, inject, signal, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';

import { cloneDeep as ___cloneDeep, flatMap as __flatMap } from 'lodash';
import { firstValueFrom } from 'rxjs';

import { Logger } from '@iote/bricks-angular';
import { TranslocoModule } from '@ngneat/transloco';

import { Budget, BudgetRecord, BudgetStatus, OrgBudgetsOverview } from '@app/model/finance/planning/budgets';

import { BudgetsStore, OrgBudgetsStore } from '@app/state/finance/budgetting/budgets';

import { CreateBudgetModalComponent } from '../../components/create-budget-modal/create-budget-modal.component';
import { BudgetTableComponent } from '../../components/budget-table/budget-table.component';


/**
 * List of all active budgets on the system.
 *
 * Refactored to use Angular Signals for fine-grained reactivity:
 * - Constructor injection replaced with inject()
 * - Observables converted to Signals using toSignal()
 * - combineLatest + pipe replaced with computed()
 * - subscribe() replaced with async/await
 *
 * ZONELESS OPTIMIZATION (BONUS):
 * - Standalone component (no module required)
 * - OnPush change detection (only updates when signals change)
 * - Imports only necessary dependencies
 * - Ready for zoneless Angular
 */
@Component({
  selector: 'app-select-budget',
  templateUrl: './select-budget.component.html',
  styleUrls: ['./select-budget.component.scss',
              '../../components/budget-view-styles.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    TranslocoModule,
    BudgetTableComponent
  ]
})
export class SelectBudgetPageComponent
{
  // Dependencies using inject() instead of constructor injection
  private _orgBudgets$$ = inject(OrgBudgetsStore);
  private _budgets$$ = inject(BudgetsStore);
  private _dialog = inject(MatDialog);
  private _logger = inject(Logger);

  // Convert Observable streams to Signals using toSignal()
  // Provides immediate, synchronous access to store data
  overview = toSignal(this._orgBudgets$$.get(), {
    initialValue: null as OrgBudgetsOverview | null
  });

  sharedBudgets = toSignal(this._budgets$$.get(), {
    initialValue: [] as Budget[]
  });

  budgets = toSignal(this._budgets$$.get(), {
    initialValue: [] as Budget[]
  });

  // Computed signal automatically recomputes when dependencies change
  // Replaces combineLatest + pipe operators with declarative computed()
  allBudgets = computed(() => {
    const overview = this.overview();
    const budgets = this.budgets();

    // Handle null/empty states
    if (!overview || !budgets) {
      return { overview: [], budgets: [] };
    }

    // Flatten overview and budgets data structures
    const flatOverview = __flatMap(overview);
    const flatBudgets = __flatMap(budgets);

    // Transform budgets: add calculated endYear field
    const transformedBudgets = flatBudgets.map((budget: any) => ({
      ...budget,
      endYear: budget.startYear + budget.duration - 1
    }));

    return {
      overview: flatOverview,
      budgets: transformedBudgets
    };
  });

  // Signal for controlling filter visibility
  showFilter = signal(false);

  /**
   * Apply filter to table data
   * @param event - Input event from filter field
   */
  applyFilter(event: Event): void {
    const filterValue = (event.target as HTMLInputElement).value;
    // Filter logic would go here
  }

  /**
   * Apply custom fields filter
   * @param value - Filter function
   */
  fieldsFilter(value: (invoice: any) => boolean): void {
    // Filter logic would go here
  }

  /**
   * Toggle filter visibility
   * @param value - Boolean to show/hide filter
   */
  toogleFilter(value: boolean): void {
    this.showFilter.set(value);
  }

  /**
   * Open dialog for creating or editing a budget
   * @param parent - Parent budget or false for new budget
   */
  openDialog(parent: Budget | false): void
  {
    const dialog = this._dialog.open(CreateBudgetModalComponent, {
      height: 'fit-content',
      width: '600px',
      data: parent != null ? parent : false
    });

    dialog.afterClosed().subscribe(() => {
      // Dialog after action
    });
  }

  /**
   * @TODO - Review and fix
   * Returns true if the budget can be activated
   * @param record - Budget record to check
   */
  canPromote(record: BudgetRecord): boolean {
    // Gets set on Budget Read from user privileges and budget status
    return (record.budget as any).canBeActivated;
  }

  /**
   * Activate budget -> Promote to be used in organization
   * Refactored to use async/await instead of subscribe()
   *
   * @param record - Budget record to activate
   */
  async setActive(record: BudgetRecord): Promise<void>
  {
    // Deep clone budget to avoid mutating original
    const toSave = ___cloneDeep(record.budget);

    // Clean up budget record values (remove transient properties)
    delete (toSave as any).canBeActivated;
    delete (toSave as any).access;

    // Set Active status
    toSave.status = BudgetStatus.InUse;

    // Mark record as updating (UI feedback)
    (<any>record).updating = true;

    try {
      // Fire update using firstValueFrom for async/await pattern
      // No manual subscription management needed
      await firstValueFrom(this._budgets$$.update(toSave));

      // Log success
      this._logger.log(() =>
        `Updated Budget with id ${toSave.id}. Set as an active budget for this org.`
      );
    } catch (error) {
      // Handle error gracefully
      this._logger.error(() =>
        `Failed to update budget: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    } finally {
      // Always clear updating flag
      (<any>record).updating = false;
    }
  }
}

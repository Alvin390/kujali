import { Component, ChangeDetectionStrategy, computed, effect, EventEmitter, inject, Input, Output, signal, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatPaginatorModule, MatPaginator } from '@angular/material/paginator';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatSortModule, MatSort } from '@angular/material/sort';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';

import { TranslocoModule } from '@ngneat/transloco';
import { FlexLayoutModule } from '@angular/flex-layout';

import { Budget, BudgetRecord } from '@app/model/finance/planning/budgets';

import { ShareBudgetModalComponent } from '../share-budget-modal/share-budget-modal.component';
import { CreateBudgetModalComponent } from '../create-budget-modal/create-budget-modal.component';
import { ChildBudgetsModalComponent } from '../../modals/child-budgets-modal/child-budgets-modal.component';

/**
 * Table component for displaying budget list
 *
 * Refactored to use Signal-based inputs and reactive patterns:
 * - Constructor injection replaced with inject()
 * - @Input Observable converted to signal-based pattern
 * - SubSink removed (signals auto-cleanup)
 * - Local state converted to signals
 * - subscribe() + tap() replaced with effect()
 * - Declarative reactive programming pattern
 *
 * ZONELESS OPTIMIZATION (BONUS):
 * - Standalone component (no module required)
 * - OnPush change detection (only updates when signals change)
 * - Imports only necessary Material modules
 * - Ready for zoneless Angular
 */
@Component({
  selector: 'app-budget-table',
  templateUrl: './budget-table.component.html',
  styleUrls: ['./budget-table.component.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatButtonModule,
    MatDialogModule,
    MatTooltipModule,
    TranslocoModule,
    FlexLayoutModule
  ]
})
export class BudgetTableComponent {

  // Dependencies using inject() instead of constructor injection
  private _router$$ = inject(Router);
  private _dialog = inject(MatDialog);

  // Signal-based input backing store
  // Traditional @Input with signal backing (compatible with Angular 16+)
  private _budgets = signal<{overview: BudgetRecord[], budgets: any[]}>({
    overview: [],
    budgets: []
  });

  /**
   * Input property that updates the internal signal
   * This pattern allows signal-based reactivity while maintaining @Input compatibility
   */
  @Input() set budgets$(value: {overview: BudgetRecord[], budgets: any[]}) {
    if (value) {
      this._budgets.set(value);
    }
  }

  @Input() canPromote = false;

  @Output() doPromote: EventEmitter<void> = new EventEmitter();

  // Material table data source (still imperative, updated via effect())
  dataSource = new MatTableDataSource();

  // Table column configuration
  displayedColumns: string[] = ['name', 'status', 'startYear', 'duration', 'actions'];

  // View children for Material table features
  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild('sort', { static: true }) sort!: MatSort;

  // Computed signals for derived state
  // Automatically recompute when source signal changes
  overviewBudgets = computed(() => this._budgets().overview);
  budgetsList = computed(() => this._budgets().budgets);

  constructor() {
    // Effect to update table data source when budgets signal changes
    // Replaces ngOnInit subscription with reactive effect()
    // Effect automatically tracks signal dependencies and re-runs when they change
    effect(() => {
      const overview = this.overviewBudgets();
      const budgets = this.budgetsList();

      // Update Material table data source
      this.dataSource.data = budgets;
    });
  }

  /**
   * Checks whether the user has access to a certain feature.
   *
   * @TODO @IanOdhiambo9 - Please put proper access control architecture in place.
   * @param requested - Access type requested
   * @returns Boolean indicating if access is granted
   */
  access(requested: any): boolean
  {
    switch (requested) {
      case 'view':
      case 'clone':
        return true; //budget.access.owner || budget.access.view || budget.access.edit;
      case 'edit':
        return true; // (budget.access.owner || budget.access.edit) && budget.status !== BudgetStatus.InUse && budget.status !== BudgetStatus.InUse;
    }
    return false;
  }

  /**
   * Lifecycle hook - set up paginator and sort after view initialization
   */
  ngAfterViewInit(): void {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  /**
   * Filter table records based on input
   * @param event - Input event containing filter value
   */
  filterAccountRecords(event: Event): void {
    const filterValue = (event.target as HTMLInputElement).value;
    this.dataSource.filter = filterValue.trim().toLowerCase();

    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  /**
   * Emit promote event to parent component
   */
  promote(): void {
    if (this.canPromote)
      this.doPromote.emit();
  }

  /**
   * Open share screen to configure budget access
   * @param parent - Budget to share
   */
  openShareBudgetDialog(parent: Budget | false): void
  {
    this._dialog.open(ShareBudgetModalComponent, {
      panelClass: 'no-pad-dialog',
      width: '600px',
      data: parent != null ? parent : false
    });
  }

  /**
   * Open clone screen to clone and reconfigure budget
   * @param parent - Budget to clone
   */
  openCloneBudgetDialog(parent: Budget | false): void {
    this._dialog.open(CreateBudgetModalComponent, {
      height: 'fit-content',
      width: '600px',
      data: parent != null ? parent : false
    });
  }

  /**
   * Open modal showing child budgets
   * @param parent - Parent budget
   */
  openChildBudgetDialog(parent: Budget): void
  {
    // Use computed signal to access overview budgets
    const overviewBudgetsValue = this.overviewBudgets();
    let children: any = overviewBudgetsValue.find((budget) => budget.budget.id === parent.id)?.children;
    children = children?.map((child: any) => child.budget);

    this._dialog.open(ChildBudgetsModalComponent, {
      height: 'fit-content',
      minWidth: '600px',
      data: {parent: parent, budgets: children}
    });
  }

  /**
   * Navigate to budget detail page
   * @param budgetId - ID of budget to view
   * @param action - Action to perform (view/edit)
   */
  goToDetail(budgetId: string, action: string): void {
    this._router$$.navigate(['budgets', budgetId, action]).then(() => this._dialog.closeAll());
  }

  /**
   * Delete budget (implementation pending)
   * @param budget - Budget to delete
   */
  deleteBudget(budget: Budget): void {
    // Implementation pending
  }

  /**
   * Translate budget status code to translation key
   * @param status - Numeric budget status
   * @returns Translation key string
   */
  translateStatus(status: number): string {
    switch (status) {
      case 1:
        return 'BUDGET.STATUS.ACTIVE';
      case 0:
        return 'BUDGET.STATUS.DESIGN';
      case 9:
        return 'BUDGET.STATUS.NO-USE';
      case -1:
        return 'BUDGET.STATUS.DELETED';
      default:
        return '';
    }
  }
}

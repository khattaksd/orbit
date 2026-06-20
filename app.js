const { createApp } = Vue;

const app = createApp({
  data() {
    return {
      view: 'dashboard',
      properties: [],
      allPayments: [],
      allExpenses: [],
      allTenants: [],
      summary: { propertyCount: 0, totalMonthlyRent: 0, rentOutstanding: 0, totalRentReceived: 0, totalExpenses: 0, netIncome: 0 },
      paymentCounts: {},
      expenseCounts: {},
      tenantCounts: {},

      // Property detail
      selectedProperty: null,
      propertyPayments: [],
      propertyExpenses: [],
      propertyTenants: [],

      // Property form
      showPropertyForm: false,
      editingProperty: null,
      propertyForm: { name: '', address: '', monthly_rent: '' },

      // Payment form
      showPaymentForm: false,
      paymentForm: { property_id: '', amount: '', period: '', paid_date: '' },

      // Expense form
      showExpenseForm: false,
      expenseForm: { property_id: '', amount: '', category: 'Repairs & Maintenance', date: '', notes: '' },

      // Tenant form
      showTenantForm: false,
      editingTenant: null,
      tenantForm: { property_id: '', name: '', email: '', phone: '', lease_start: '', lease_end: '', monthly_rent: '' }
    };
  },

  async mounted() {
    await this.loadAll();
  },

  methods: {
    async loadAll() {
      this.properties = await getAll('properties');
      this.allPayments = await getAll('payments');
      this.allExpenses = await getAll('expenses');
      try {
        this.allTenants = await getAll('tenants');
      } catch {
        this.allTenants = [];
      }
      this.summary = await getDashboardSummary();
      this.computeCounts();
    },

    computeCounts() {
      const pc = {};
      const ec = {};
      const tc = {};
      for (const p of this.allPayments) pc[p.property_id] = (pc[p.property_id] || 0) + 1;
      for (const e of this.allExpenses) ec[e.property_id] = (ec[e.property_id] || 0) + 1;
      for (const t of this.allTenants) tc[t.property_id] = (tc[t.property_id] || 0) + 1;
      this.paymentCounts = pc;
      this.expenseCounts = ec;
      this.tenantCounts = tc;
    },

    propertyName(id) {
      const p = this.properties.find(x => x.id === id);
      return p ? p.name : 'Unknown';
    },

    // --- Properties ---
    openAddProperty() {
      this.editingProperty = null;
      this.propertyForm = { name: '', address: '', monthly_rent: '' };
      this.showPropertyForm = true;
    },

    openEditProperty(prop) {
      this.editingProperty = prop;
      this.propertyForm = { name: prop.name, address: prop.address || '', monthly_rent: prop.monthly_rent || '' };
      this.showPropertyForm = true;
    },

    async saveProperty() {
      if (!this.propertyForm.name) return alert('Property name is required.');
      if (this.editingProperty) {
        await update('properties', { ...this.editingProperty, ...this.propertyForm, monthly_rent: Number(this.propertyForm.monthly_rent) || 0 });
      } else {
        await add('properties', { ...this.propertyForm, monthly_rent: Number(this.propertyForm.monthly_rent) || 0 });
      }
      this.showPropertyForm = false;
      await this.loadAll();
    },

    async deleteProperty(id) {
      if (!confirm('Delete this property and all its payments, expenses & tenants?')) return;
      const payments = await getPaymentsForProperty(id);
      const expenses = await getExpensesForProperty(id);
      const tenants = await getTenantsForProperty(id);
      for (const p of payments) await remove('payments', p.id);
      for (const e of expenses) await remove('expenses', e.id);
      for (const t of tenants) await remove('tenants', t.id);
      await remove('properties', id);
      if (this.selectedProperty && this.selectedProperty.id === id) {
        this.view = 'properties';
        this.selectedProperty = null;
      }
      await this.loadAll();
    },

    // --- Property Detail ---
    async viewProperty(prop) {
      this.selectedProperty = prop;
      this.propertyPayments = await getPaymentsForProperty(prop.id);
      this.propertyExpenses = await getExpensesForProperty(prop.id);
      this.propertyTenants = await getTenantsForProperty(prop.id);
      this.view = 'property-detail';
    },

    // --- Payments ---
    openAddPayment(property) {
      this.paymentForm = {
        property_id: property ? property.id : '',
        amount: property ? property.monthly_rent : '',
        period: '',
        paid_date: new Date().toISOString().split('T')[0]
      };
      this.showPaymentForm = true;
    },

    async savePayment() {
      if (!this.paymentForm.property_id) return alert('Please select a property.');
      if (!this.paymentForm.amount) return alert('Amount is required.');
      await add('payments', {
        property_id: Number(this.paymentForm.property_id),
        amount: Number(this.paymentForm.amount),
        period: this.paymentForm.period,
        paid_date: this.paymentForm.paid_date
      });
      this.showPaymentForm = false;
      await this.loadAll();
      if (this.selectedProperty) {
        this.propertyPayments = await getPaymentsForProperty(this.selectedProperty.id);
      }
    },

    async deletePayment(id) {
      if (!confirm('Delete this payment?')) return;
      await remove('payments', id);
      await this.loadAll();
      if (this.selectedProperty) {
        this.propertyPayments = await getPaymentsForProperty(this.selectedProperty.id);
      }
    },

    // --- Expenses ---
    openAddExpense(property) {
      this.expenseForm = {
        property_id: property ? property.id : '',
        amount: '',
        category: 'Repairs & Maintenance',
        date: new Date().toISOString().split('T')[0],
        notes: ''
      };
      this.showExpenseForm = true;
    },

    async saveExpense() {
      if (!this.expenseForm.property_id) return alert('Please select a property.');
      if (!this.expenseForm.amount) return alert('Amount is required.');
      await add('expenses', {
        property_id: Number(this.expenseForm.property_id),
        amount: Number(this.expenseForm.amount),
        category: this.expenseForm.category,
        date: this.expenseForm.date,
        notes: this.expenseForm.notes
      });
      this.showExpenseForm = false;
      await this.loadAll();
      if (this.selectedProperty) {
        this.propertyExpenses = await getExpensesForProperty(this.selectedProperty.id);
      }
    },

    async deleteExpense(id) {
      if (!confirm('Delete this expense?')) return;
      await remove('expenses', id);
      await this.loadAll();
      if (this.selectedProperty) {
        this.propertyExpenses = await getExpensesForProperty(this.selectedProperty.id);
      }
    },

    // --- Tenants ---
    openAddTenant(property) {
      this.editingTenant = null;
      this.tenantForm = {
        property_id: property ? property.id : '',
        name: '',
        email: '',
        phone: '',
        lease_start: '',
        lease_end: '',
        monthly_rent: property ? property.monthly_rent : ''
      };
      this.showTenantForm = true;
    },

    openEditTenant(tenant) {
      this.editingTenant = tenant;
      this.tenantForm = {
        property_id: tenant.property_id,
        name: tenant.name,
        email: tenant.email || '',
        phone: tenant.phone || '',
        lease_start: tenant.lease_start || '',
        lease_end: tenant.lease_end || '',
        monthly_rent: tenant.monthly_rent || ''
      };
      this.showTenantForm = true;
    },

    async saveTenant() {
      if (!this.tenantForm.property_id) return alert('Please select a property.');
      if (!this.tenantForm.name) return alert('Tenant name is required.');
      const data = {
        property_id: Number(this.tenantForm.property_id),
        name: this.tenantForm.name,
        email: this.tenantForm.email,
        phone: this.tenantForm.phone,
        lease_start: this.tenantForm.lease_start,
        lease_end: this.tenantForm.lease_end,
        monthly_rent: Number(this.tenantForm.monthly_rent) || 0
      };
      if (this.editingTenant) {
        await update('tenants', { ...this.editingTenant, ...data });
      } else {
        await add('tenants', data);
      }
      this.showTenantForm = false;
      await this.loadAll();
      if (this.selectedProperty) {
        this.propertyTenants = await getTenantsForProperty(this.selectedProperty.id);
      }
    },

    async deleteTenant(id) {
      if (!confirm('Delete this tenant?')) return;
      await remove('tenants', id);
      await this.loadAll();
      if (this.selectedProperty) {
        this.propertyTenants = await getTenantsForProperty(this.selectedProperty.id);
      }
    }
  }
});

app.mount('#app');
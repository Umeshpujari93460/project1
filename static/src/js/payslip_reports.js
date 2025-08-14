odoo.define('hr_xploria.employees.payslip.reports', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');

    // Employees Payslip Reports View Action
    var hrms_employees_payslip_reports_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.filter_dict = {};
        },

        events: {
            'change #report_compare_with_id': 'change_report_compare_with_id',
            'click .generate_payslip_report': 'click_generate_payslip_report',
            'click .compare_payslip': 'click_compare_payslip',
            'click .compare_components_data': 'click_compare_components_data',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            self.dpds = [{
                    'model': 'account.fiscalyear',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#payslip_fiscal_year_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                }, {
                    'model': 'account.period',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#source_payslip_fiscal_period_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                }, {
                    'model': 'account.period',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#compare_payslip_fiscal_period_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                },
            ];
            $('.headerKeyAttributes').empty().append(QWeb.render('EmployeesPayslipReportHeader',{'session': session}));
            self.$el.append(QWeb.render('EmployeesPayslipReports', {'session': session}));
            self.dpd_load([]);
        },

        dpd_load: function(data) {
            var self = this;
            var dpds = self.dpds;
            $.each(dpds, function(index) {
                var dpd = dpds[index];
                if ($(dpd.elementId).closest('.modal-content').length != 0)
                    var dropdownParent = $(dpd.elementId).closest('.modal-content');
                else
                    var dropdownParent = $(document.body)
                self.$(dpd.elementId).select9({
                    ajax: {
                        url: function(params) {
                            return '/FetchDropdownData';
                        },
                        quietMillis: 200,
                        data: function(params) {
                            var query = {
                                search: params.term, //search term
                                page: params.page - 1 || 0, // page number
                                fields: dpd.fields,
                                model: dpd.model,
                                filterFields: dpd.filter,
                                operator: dpd.operator,
                                sorting_field: dpd.sorting_field,
                                current_field_id: dpd.elementId
                            }
                            /*if (dpd.elementId == '#source_payslip_fiscal_period_id') {
                                query['current_field_id'] = dpd.elementId;
                                query['dependent_value'] = self.$('#payslip_fiscal_year_id').val();
                            }
                            if('modal_type' in dpd){
                                if (dpd.elementId == '#payslip_fiscal_year_id') {
                                    query['current_field_id'] = dpd.elementId;
                                    query['dependent_value'] = self.$('#payslip_fiscal_year_id').val();
                                } else {
                                    query['current_field_id'] = dpd.elementId;
                                }
                            }*/
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            // var index = 0
                            var total_count = 0;
                            var page = params.page || 1;
                            var ip_data = jQuery.parseJSON(data)
                            total_count = ip_data.total_count
                            return {
                                results: ip_data.results,
                                pagination: {
                                    more: (page * 10) < total_count
                                }
                            };
                        }
                    },
                    dropdownParent: dropdownParent
                }).on('select9:opening', function(e) {
                    $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
                });
            });
        },

        change_report_compare_with_id: function(event){
            var self = this;
            if(self.$el.find('#report_compare_with_id').val() == 'Payslips'){
                self.$el.find('.compare_payslip_fiscal_period_div .form-floating').removeClass('d-none');
            } else {
                self.$el.find('.compare_payslip_fiscal_period_div .form-floating').addClass('d-none');
                self.$el.find('#compare_payslip_fiscal_period_id').val(null).trigger('change');
            }
        },

        click_generate_payslip_report: function(event){
            var self = this;
            var data = {};
            var validation_flag = true;
            self.$el.find("#source_payslip_fiscal_period_id").siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
            self.$el.find("#report_compare_with_id").removeClass('border-danger');
            self.$el.find("#compare_payslip_fiscal_period_id").siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
            data['source_period_id'] = self.$el.find('#source_payslip_fiscal_period_id').val();
            data['compare_with'] = self.$el.find('#report_compare_with_id').val();
            data['compare_period_ids'] = self.$el.find('#compare_payslip_fiscal_period_id').val();
            if (!data['source_period_id']){
                validation_flag = false;
            }

            if (!data['compare_with']){
                validation_flag = false;
            }

            if (data['compare_with'] == 'Payslips'){
                if (data['compare_period_ids'] && data['compare_period_ids'].length){
                    validation_flag = true;
                } else {
                    validation_flag = false;
                }
            }

            if(validation_flag){
                rpc.query({
                    model: 'employee.payslip.data',
                    method: 'get_employees_payslip_report_data',
                    args: [data],
                }).then(function(result) {
                    if (data['compare_with'] == 'Payslips'){
                        console.log("RESULT", result);
                        self.$el.find('.PayslipReportTableContent').empty().append(QWeb.render('PayslipReportTableContent', {
                            result: result.data, 'session': session, 'header': result.header
                        }));
                    } else {
                        console.log("RESULT", result);
                        if(result['error'] == false) {
                            self.$el.find('.PayslipReportTableContent').empty().append(QWeb.render('PayslipComponentReportTableContent', {
                                result: result.output_data, 'session': session
                            }));
                        } else {
//                            self.$el.find('.PayslipReportTableContent').empty().append("No Data Found");
                            $.toast({
                                heading: 'Warning',
                                text: "No Payslip Found",
                                showHideTransition: 'slide',
                                icon: 'error',
                                position: 'top-right',
                                loader: true,
                                stack : 1,
                                hideAfter : 5000,
                                loaderBg: '#FFB91D'
                            });
                        }
                    }
                });
            } else {
                self.$el.find("#source_payslip_fiscal_period_id").siblings(".select9-container").find(".select9-selection").addClass('border-danger');
                self.$el.find("#report_compare_with_id").addClass('border-danger');
                self.$el.find("#compare_payslip_fiscal_period_id").siblings(".select9-container").find(".select9-selection").addClass('border-danger');
            }
        },

        click_compare_components_data: function(event){
            var self = this;
            var currentTarget = $(event.currentTarget);
            var data = {};
            data['payslip_id'] = $(event.currentTarget).attr("payslip_id");
            data['employee_id'] = $(event.currentTarget).attr("employee_id");
            rpc.query({
                model: 'employee.payslip.data',
                method: 'get_payslips_components_comparison_data',
                args: [data],
            }).then(function(result) {
                console.log("DATA", result);
                self.$el.find("#PayslipReportTableModal").modal('show');
                self.$el.find("#PayslipReportTableModal .modal-body").empty().append(QWeb.render('PayslipReportPayslipCompareComponentsTableContent', {'session': session, 'result': result}));
                /*if(result['target_data'].length == 0){
                    var colIndex = currentTarget.index();
                    var headerText = self.$el.find('.PayslipReportTableContent table thead th').eq(colIndex).text();
                    self.$el.find("#PayslipReportTableModal .modal-body table thead tr").find('th').eq(2).text(headerText);
                }*/
            });
        },

        click_compare_payslip: function(event){
            var self = this;
            var currentTarget = $(event.currentTarget);
            var data = {};
            data['target_payslip_id'] = $(event.currentTarget).attr("payslip_id");
            data['source_payslip_id'] = $(event.currentTarget).attr("source_payslip_id");
            rpc.query({
                model: 'employee.payslip.data',
                method: 'get_payslips_comparison_data',
                args: [data],
            }).then(function(result) {
                console.log("DATA", result);
                self.$el.find("#PayslipReportTableModal").modal('show');
                self.$el.find("#PayslipReportTableModal .modal-body").empty().append(QWeb.render('PayslipReportPayslipCompareTableContent', {'session': session, 'result': result}));
                if(result['target_data'].length == 0){
                    var colIndex = currentTarget.index();
                    var headerText = self.$el.find('.PayslipReportTableContent table thead th').eq(colIndex).text();
                    self.$el.find("#PayslipReportTableModal .modal-body table thead tr").find('th').eq(2).text(headerText);
                }
            });
        },

        destroy: function() {
            $('.headerKeyAttributes').empty();
            this._super.apply(this, arguments);
        },

    });

     // Add Extended Action to Core Registry
    core.action_registry.add('hrms.employees.payslip.reports.view', hrms_employees_payslip_reports_view_action);
});
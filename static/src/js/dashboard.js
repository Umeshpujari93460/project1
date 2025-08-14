odoo.define('hr_xploria.dashboard', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');

    var hr_xploria_leave_management_dashboard = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
        },

        events: {
            'click .dashboard_card': 'clicked_dashboard_card',
            'click .approve_leave_row': 'click_approve_leave_row',
            'click .reject_leave_row': 'click_reject_leave_row',
            'click .navigate_leave_form': 'click_navigate_leave_form',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            rpc.query({
                model: 'ir.http',
                method: 'is_admin_loggedIn',
                args: [],
            }).then(function(result) {
            	if(result){
					self.$el.append(QWeb.render('XploriaLeaveAdminDashboard'));
            		self.update_card_data();
            		self.render_approval_pending_leaves();
				}
            });
        },
        
        update_card_data: function(event) {
            var self = this;
            rpc.query({
                model: 'hr.employee.leave',
                method: 'get_dashboard_count',
                args: [],
            }).then(function(result) {
                self.$el.find('.pending_approval_count_val').text(result['submitted_count']);
                self.$el.find('.approved_leave_count_val').text(result['approved_count']);
                self.$el.find('.rejected_leave_count_val').text(result['rejected_count']);
            });
        },
        
        click_approve_leave_row: function(event) {
            var self = this;
            swal({
	              title: "Do you want to approve?",
	              type: "warning",
	              showCancelButton: true,
	              confirmButtonText: "Yes, Proceed!",
	              confirmButtonColor: "var(--color-primary-dft)",
	              closeOnConfirm: true,
	            },
	            function(isconfirm){
					if(isconfirm){
			            rpc.query({
			                model: 'hr.employee.leave',
			                method: 'approve_employee_leave',
			                args: [$(event.currentTarget).attr("data-id")],
			            }).then(function(result) {
			                self.$el.find('#action_employee_pending_leave_data').dataTable().fnDestroy();
			                $(event.currentTarget).closest('tr').remove();
			                self.$el.find('#action_employee_pending_leave_data').dataTable({paging: false,searching:false,responsive: true,info:false});
			                self.update_card_data();
			            });
	    			}
        		}
            );
        },
        
        click_navigate_leave_form: function(event) {
            var self = this;
            sessionStorage.setItem('leave_data_id', JSON.stringify({
                "id": parseInt($(event.currentTarget).attr('data_id'))
            }));
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.employee.leave.form.view',
                'target': 'current',
                'fromScreen' : 'hr.xploria.leave.management.dashboard',
                'form_id': parseInt($(event.currentTarget).attr('data_id')),
                'is_create': false,
            });
            self.destroy();
        },
        
        click_reject_leave_row: function(event) {
            var self = this;
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.employee.leave.reject.view',
                'target': 'new',
                'name': 'Leave Rejection',
                'fromScreen' : 'hr.xploria.hrms.employee.overview.dashboard',
                'leave_id': parseInt($(event.currentTarget).attr("data-id")),
            },{'on_close':function(e){
                self.start();
			}}).then(function(){
                $(".o_technical_modal.show").addClass("leave_rejection_modal");
                $(".o_technical_modal.show.leave_rejection_modal").find(".modal-dialog").addClass("modal-xl").removeClass("modal-lg");
                $(".leave_rejection_modal").find(".o_action").removeClass("o_action");
            });
            /*swal({
	              title: "Do you want to reject?",
	              type: "warning",
	              showCancelButton: true,
	              confirmButtonText: "Yes, Proceed!",
	              confirmButtonColor: "var(--color-primary-dft)",
	              closeOnConfirm: true,
	            },
	            function(isconfirm){
					if(isconfirm){
			            rpc.query({
			                model: 'hr.employee.leave',
			                method: 'reject_employee_leave',
			                args: [$(event.currentTarget).attr("data-id")],
			            }).then(function(result) {
			                self.$el.find('#action_employee_pending_leave_data').dataTable().fnDestroy();
			                $(event.currentTarget).closest('tr').remove();
			                self.$el.find('#action_employee_pending_leave_data').dataTable({paging: false,searching:false,responsive: true,info:false});
			                self.update_card_data();
			            });
		            }
	            }
            );*/
        },
        
        clicked_dashboard_card: function(event) {
            var self = this;
            self.$el.find('.dashboard-card-table #render_topic').text($(event.currentTarget).attr('data-heading'));
            if ($(event.currentTarget).attr("data-heading") == 'Pending for Approval') {
                self.render_approval_pending_leaves();
            } else if ($(event.currentTarget).attr("data-heading") == 'Leave(s) Approved') {
                self.render_employee_leave_approval_data();
            } else if ($(event.currentTarget).attr("data-heading") == 'Leave(s) Rejected') {
                self.render_employee_leave_rejected_data();
            }
        },
        
        render_approval_pending_leaves: function(event) {
            var self = this;
            rpc.query({
                model: 'hr.employee.leave',
                method: 'get_approval_pending_leave_data',
                args: [],
            }).then(function(result) {
                self.$el.find('.dashboard-card-table #render_topic').text('Pending for Approval');
                var header = ["Select", "Employee ID", "Type", "Name", "From Date", "To Date", "Leave Type", "No Of Days", "Status","Actions"];
                var table = dict_table_generator(header, result['data'], result['keys'], 'action_employee_pending_leave_data');
                self.$el.find('.actions_section').empty().append('<table id="action_employee_pending_leave_data" class="table table-hover position-relative">' + table + '</table>');
                self.$el.find('#action_employee_pending_leave_data').dataTable({paging: false,searching:false,responsive: true,info:false});
            });
        },

        render_employee_leave_approval_data: function(event) {
            var self = this;
            rpc.query({
                model: 'hr.employee.leave',
                method: 'get_approved_leave_data',
                args: [],
            }).then(function(result) {
                // self.$el.find('.dashboard-card-table #render_topic').text('Pending for Approval');
                var header = ["Select", "Employee ID", "Type", "Name", "From Date", "To Date", "Leave Type", "No Of Days", "Approved By"];
                var table = dict_table_generator(header, result['data'], result['keys'], 'action_employee_leave_approval_data');
                self.$el.find('.actions_section').empty().append('<table id="action_employee_leave_approval_data" class="table table-hover position-relative">' + table + '</table>');
                self.$el.find('#action_employee_leave_approval_data').dataTable({paging: false,searching:false,responsive: true,info:false});
            });
        },
        
        render_employee_leave_rejected_data: function(event) {
            var self = this;
            rpc.query({
                model: 'hr.employee.leave',
                method: 'get_rejected_leave_data',
                args: [],
            }).then(function(result) {
                // self.$el.find('.dashboard-card-table #render_topic').text('Pending for Approval');
                var header = ["Select", "Employee ID", "Type", "Name", "From Date", "To Date", "Leave Type", "No Of Days", "Rejected By"];
                var table = dict_table_generator(header, result['data'], result['keys'], 'action_employee_leave_rejected_table');
                self.$el.find('.actions_section').empty().append('<table id="action_employee_leave_rejected_table" class="table table-hover position-relative">' + table + '</table>');
                self.$el.find('#action_employee_leave_rejected_table').dataTable({paging: false,searching:false,responsive: true,info:false});
            });
        },

        destroy: function() {
            $('.headerKeyAttributes').empty();
            this._super.apply(this, arguments);
        },

    });

    var hr_xploria_hrms_employee_dashboard = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            ajax.rpc("/web/session/get_session_info", {}).then(function(result) {
                session.notice_period_days = result.notice_period_days
            });
        },

        events: {
            'click .dashboard_card': 'click_dashboard_card',
            'click .approve_leave_row': 'click_approve_leave_row',
            'click .reject_leave_row': 'click_reject_leave_row',
            'click .reject_exit_row': 'click_reject_exit_row',
            'click .approve_revoke_exit_row ': 'click_approve_revoke_exit_row',
            'click .save_approve_revoke_exit_row':'click_save_approve_revoke_exit_row',
            'click .approve_exit_row': 'click_approve_exit_row',
            'click .save_approve_exit_row': 'click_save_approve_exit_row',
            'click .evi-calender-alt-2': 'click_init_calendar_icon',
            'click .reject_save_exit_row': 'click_reject_save_exit_row',
            'click .employee_profile_leave_count_tree': 'click_employee_profile_leave_count_tree',
            'click .navigate_leave_form': 'click_navigate_leave_form',
            'click .pending_approval_reimburse_card': 'click_pending_approval_reimburse_card',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            rpc.query({
                model: 'ir.http',
                method: 'is_admin_loggedIn',
                args: [],
            }).then(function(result) {
            	if(result){
		            self.$el.append(QWeb.render('XploriaHRMSEmployeeDashboard'));
		            self.update_card_data();
		            self.render_approval_pending_leaves();
		        }
            });
        },
        
        update_card_data: function(event) {
            var self = this;
            rpc.query({
                model: 'employee.profile',
                method: 'get_employee_dashboard_count',
                args: [],
            }).then(function(result) {
                self.$el.find('.no_of_employees_val').text(result['employee_count']);
                self.$el.find('.employee_leaves_submitted_val').text(result['submitted_leaves_count']);
                self.$el.find('.employee_exit_submitted_val').text(result['submitted_exits_count']);
            });
            rpc.query({
                model: 'employee.reimbursement.details',
                method: 'get_pending_approval_reimbursement_count',
                args: [],
            }).then(function(result) {
                self.$el.find('.reimbursement_counter').text(result);
                self.$el.find('.employee_reimbursement_val').text(result);
            });
        },
        
        click_dashboard_card: function(event){
            var self = this;
            if($(event.currentTarget).attr('data-heading') == 'No. of Employees'){
                self.do_action({
                    type: 'ir.actions.client', 
                    tag: 'hr.xploria.candidate.profile.tree.view',
                    target: 'current',
                });
            } else  if ($(event.currentTarget).attr("data-heading") == 'Leaves Submitted') {
                self.render_approval_pending_leaves();
            } else  if ($(event.currentTarget).attr("data-heading") == 'Exit Submitted') {
                self.render_approval_pending_exit();
            } else if($(event.currentTarget).attr("data-heading") == 'Employees/Leaves'){
                self.render_employees_leave_details();
                /*self.do_action({
                    type: 'ir.actions.client', 
                    tag: 'hr.xploria.employee.leaves.tree.view',
                    target: 'new',
                    name: 'Employees/Leaves Count'
                });*/
            }
            else if($(event.currentTarget).attr("data-heading") == 'Employee Reimbursement'){
                self.render_pending_approval_reimburse_card();
            }
        },
        
        click_employee_profile_leave_count_tree: function(event) {
            var self = this;
            var empid = $(event.currentTarget).closest('tr').attr('rec_id');
            rpc.query({
                model: 'hr.employee.leave',
                method: 'get_employee_leave_details',
                args: [empid],
            }).then(function(result) {
                self.$el.find('#modalViewEmployeesLeaveData').modal('show');
                var header = ["Employee ID", "Name", "From Date", "To Date", "Leave Type", "No Of Days","Status"];
                var table = dict_table_generator(header, result['data'], result['keys'], 'action_employee_leave_details_data');
                self.$el.find('#modalViewEmployeesLeaveData .modal-body').empty().append('<table id="action_employee_leave_details_data" class="table table-hover position-relative">' + table + '</table>');
                self.$el.find('#modalViewEmployeesLeaveData .modal-body #action_employee_leave_details_data').dataTable({paging: false,searching:false,responsive: true,info:false});
            });
        },
        
        render_employees_leave_details: function(event) {
            var self = this;
            rpc.query({
                model: 'hr.employee.leave',
                method: 'get_employees_leaves_count_data',
                args: [],
            }).then(function(result) {
                self.$el.find('.dashboard-card-table #render_topic').text('Employees / Leaves');
                
                
                self.$el.find('.actions_section').empty().append(QWeb.render('EmployeeProfileLeaveCountTreeView', {result: result, 'session': session}));
                self.$el.find("#employee_profile_leave_count_tree_view_table").dataTable({paging: false,searching:false,responsive: true,info:false});
                
                /*var header = ["Select", "Employee ID", "Name", "From Date", "To Date", "Leave Type", "No Of Days", "Status","Actions"];
                var table = dict_table_generator(header, result['data'], result['keys'], 'action_employee_pending_leave_data');
                self.$el.find('.actions_section').empty().append('<table id="action_employee_pending_leave_data" class="table table-hover position-relative">' + table + '</table>');
                self.$el.find('#action_employee_pending_leave_data').dataTable({paging: false,searching:false,responsive: true,info:false});*/
            });
        },
        
        render_approval_pending_exit: function(event) {
            var self = this;
            rpc.query({
                model: 'employee.exit.data',
                method: 'get_approval_pending_leave_data',
                args: [],
            }).then(function(result) {
                self.$el.find('.dashboard-card-table #render_topic').text('Exits Submitted');
                var header = ["Select", "Employee ID", "Name", "Resignation Type", "Submitted Date", "Status","Actions"];
                var table = dict_table_generator(header, result['data'], result['keys'], 'action_employee_pending_exit_data');
                self.$el.find('.actions_section').empty().append('<table id="action_employee_pending_exit_data" class="table table-hover position-relative">' + table + '</table>');
                self.$el.find('#action_employee_pending_exit_data').dataTable({paging: false,searching:false,responsive: true,info:false});
            });
        },
        
        click_navigate_leave_form: function(event) {
            var self = this;
            sessionStorage.setItem('leave_data_id', JSON.stringify({
                "id": parseInt($(event.currentTarget).attr('data_id'))
            }));
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.employee.leave.form.view',
                'target': 'current',
                'fromScreen' : 'hr.xploria.hrms.employee.dashboard',
                'form_id': parseInt($(event.currentTarget).attr('data_id')),
                'is_create': false,
            });
            self.destroy();
        },

        render_pending_approval_reimburse_card: function(event) {
            var self = this;
            self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.employee.reimbursement.approval.view',
                name: 'Approve Reimbursement Data',
                target: 'new',
                employeeId: self.EmployeeProfileId,
                reimbursementId: false,
            },{'on_close':function(e){
                self.update_card_data();
			}}).then(function(){
                $(".o_technical_modal.show").addClass("reimbursement_approval_modal");
                $(".reimbursement_approval_modal").find(".o_action").removeClass("o_action");
                $(".reimbursement_approval_modal").find(".modal-dialog").attr('style','max-width:70% !important')
            });
        },

        render_approval_pending_leaves: function(event) {
            var self = this;
            rpc.query({
                model: 'hr.employee.leave',
                method: 'get_approval_pending_leave_data',
                args: [],
            }).then(function(result) {
                self.$el.find('.dashboard-card-table #render_topic').text('Leaves Submitted');
                var header = ["Select", "Employee ID", "Type" ,"Name", "From Date", "To Date", "Leave Type", "No Of Days", "Status","Actions"];
                var table = dict_table_generator(header, result['data'], result['keys'], 'action_employee_pending_leave_data');
                self.$el.find('.actions_section').empty().append('<table id="action_employee_pending_leave_data" class="table table-hover position-relative">' + table + '</table>');
                self.$el.find('#action_employee_pending_leave_data').dataTable({paging: false,searching:false,responsive: true,info:false});
            });
        },

        click_approve_leave_row: function(event) {
            var self = this;
            swal({
	              title: "Do you want to approve?",
	              type: "warning",
	              showCancelButton: true,
	              confirmButtonText: "Yes, Proceed!",
	              confirmButtonColor: "var(--color-primary-dft)",
	              closeOnConfirm: true,
	            },
	            function(isconfirm){
					if(isconfirm){
			            rpc.query({
			                model: 'hr.employee.leave',
			                method: 'approve_employee_leave',
			                args: [$(event.currentTarget).attr("data-id")],
			            }).then(function(result) {
			                self.$el.find('#action_employee_pending_leave_data').dataTable().fnDestroy();
			                $(event.currentTarget).closest('tr').remove();
			                self.$el.find('#action_employee_pending_leave_data').dataTable({paging: false,searching:false,responsive: true,info:false});
			                self.update_card_data();
			            });
			        }
			    }
			);
        },
        
        click_reject_leave_row: function(event) {
            // Admin Dashboard
            var self = this;
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.employee.leave.reject.view',
                'target': 'new',
                'name': 'Leave Rejection',
                'fromScreen' : 'hr.xploria.hrms.employee.overview.dashboard',
                'leave_id': parseInt($(event.currentTarget).attr("data-id")),
            },{'on_close':function(e){
                self.start();
			}}).then(function(){
                $(".o_technical_modal.show").addClass("leave_rejection_modal");
                $(".o_technical_modal.show.leave_rejection_modal").find(".modal-dialog").addClass("modal-xl").removeClass("modal-lg");
                $(".leave_rejection_modal").find(".o_action").removeClass("o_action");
            });
            /*swal({
	              title: "Do you want to reject?",
	              type: "warning",
	              showCancelButton: true,
	              confirmButtonText: "Yes, Proceed!",
	              confirmButtonColor: "var(--color-primary-dft)",
	              closeOnConfirm: true,
	            },
	            function(isconfirm){
					if(isconfirm){
			            rpc.query({
			                model: 'hr.employee.leave',
			                method: 'reject_employee_leave',
			                args: [$(event.currentTarget).attr("data-id")],
			            }).then(function(result) {
			                self.$el.find('#action_employee_pending_leave_data').dataTable().fnDestroy();
			                $(event.currentTarget).closest('tr').remove();
			                self.$el.find('#action_employee_pending_leave_data').dataTable({paging: false,searching:false,responsive: true,info:false});
			                self.update_card_data();
			            });
		            }
	            }
            );*/
        },
        
        click_reject_save_exit_row: function(event) {
            var self = this;
            var data ={};
            data['workflow_comments'] = CKEDITOR.instances['exit_admin_comments_editor'].getData();
            data['email_body'] = CKEDITOR.instances['exit_approval_email_editor'].getData();
            rpc.query({
                model: 'employee.exit.data',
                method: 'reject_employee_exit',
                args: [$(event.currentTarget).attr("data-id"), data],
            }).then(function(result) {
                self.$el.find("#modalApproveEmployeesExitData").modal("hide");
                $.toast({
                    heading: 'Success',
                    text: 'Saved Successfully',
                    showHideTransition: 'slide',
                    icon: 'success',
                    position: 'top-right', 
                    loader: true,  
                    hideAfter : 5000, 
                    stack : 1,
                    loaderBg: '#FFB91D'  
                });
                self.$el.find("#modalApproveEmployeesExitData .employee_relieving_date_div").hide();
                if (CKEDITOR.instances.exit_admin_comments_editor){
                    CKEDITOR.instances['exit_admin_comments_editor'].destroy();
                }
                if (CKEDITOR.instances.exit_approval_email_editor){
                    CKEDITOR.instances['exit_approval_email_editor'].destroy();
                }
                self.$el.find('#action_employee_pending_exit_data').dataTable().fnDestroy();
                $(event.currentTarget).closest('tr').remove();
                self.$el.find('#action_employee_pending_exit_data').dataTable({paging: false,searching:false,responsive: true,info:false});
                self.update_card_data();
            });
        },
        
        click_reject_exit_row: function(event) {
            var self = this;
            self.$el.find("#modalApproveEmployeesExitData .employee_relieving_date_div").hide();
            self.$el.find("#modalApproveEmployeesExitData #employee_relieving_date").val('');
            self.$el.find("#modalApproveEmployeesExitData #exit_admin_comments_editor").val('');
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").addClass("reject_save_exit_row");
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").removeClass("save_approve_exit_row");
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").removeClass("save_approve_revoke_exit_row");
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").attr('data-id', $(event.currentTarget).attr("data-id"));
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").text('Reject');
            self.$el.find('#exit_admin_comments_editor').ckeditor({
                removePlugins: 'sourcearea',
                height: '315px',
                width:'100%',
                resize_enabled : false,
                removePlugins: 'pastefromword',
                forcePasteAsPlainText : false,
                basicEntities : true,
                entities : true,
                entities_latin : false,
                entities_greek : false,
                entities_processNumerical : false,
                fillEmptyBlocks : function (element) {return true;},
            });
            ajax.jsonRpc('/web/dataset/call', 'call', {
                model: 'employee.exit.data',
                method: 'get_exit_reject_email',
                args:[$(event.currentTarget).attr("data-id")],
            }).then(function (result) {
                if(result){
                    self.$el.find("#modalApproveEmployeesExitData #exit_approval_email_editor").val(result);
                    self.$el.find('#exit_approval_email_editor').ckeditor({
                        removePlugins: 'sourcearea',
                        height: '315px',
                        width:'100%',
                        resize_enabled : false,
                        removePlugins: 'pastefromword',
                        forcePasteAsPlainText : false,
                        basicEntities : true,
                        entities : true,
                        entities_latin : false,
                        entities_greek : false,
                        entities_processNumerical : false,
                        fillEmptyBlocks : function (element) {return true;},
                    });
                }
            }).guardedCatch(function(error, event) {
                console.log("Error: ", error)
            });
            self.$el.find("#modalApproveEmployeesExitData").modal("show");
            self.$el.find(".date-picker").each(function() {
                $(this).datepicker({
                    format: 'dd/mm/yyyy',
                    autoclose: true,
                    todayBtn: "linked",
                    maxViewMode: 'years',
                });
            });
        },
        
        click_approve_revoke_exit_row: function(event) {
            var self = this;
            self.$el.find("#modalApproveEmployeesExitData .employee_relieving_date_div").hide();
            self.$el.find("#modalApproveEmployeesExitData #employee_relieving_date").val('');
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").removeClass("reject_save_exit_row");
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").removeClass("save_approve_exit_row");
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").addClass("save_approve_revoke_exit_row");
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").attr('data-id', $(event.currentTarget).attr("data-id"));
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").text('Approve');
            self.$el.find('#exit_admin_comments_editor').ckeditor({
                removePlugins: 'sourcearea',
                height: '315px',
                width:'100%',
                resize_enabled : false,
                removePlugins: 'pastefromword',
                forcePasteAsPlainText : false,
                basicEntities : true,
                entities : true,
                entities_latin : false,
                entities_greek : false,
                entities_processNumerical : false,
                fillEmptyBlocks : function (element) {return true;},
            });
            ajax.jsonRpc('/web/dataset/call', 'call', {
                model: 'employee.exit.data',
                method: 'get_exit_revoke_approval_email',
                args:[$(event.currentTarget).attr("data-id")],
            }).then(function (result) {
                if(result){
                    self.$el.find('#exit_approval_email_editor').ckeditor({
                        removePlugins: 'sourcearea',
                        height: '315px',
                        width:'100%',
                        resize_enabled : false,
                        removePlugins: 'pastefromword',
                        forcePasteAsPlainText : false,
                        basicEntities : true,
                        entities : true,
                        entities_latin : false,
                        entities_greek : false,
                        entities_processNumerical : false,
                        fillEmptyBlocks : function (element) {return true;},
                    });
                }
            }).guardedCatch(function(error, event) {
                console.log("Error: ", error)
            });
            self.$el.find("#modalApproveEmployeesExitData").modal("show");
            self.$el.find(".date-picker").each(function() {
                $(this).datepicker({
                    format: 'dd/mm/yyyy',
                    autoclose: true,
                    todayBtn: "linked",
                    maxViewMode: 'years',
                });
            });
        },
        
        click_save_approve_revoke_exit_row: function(event) {
            var self = this;
            var data ={};
            data['workflow_comments'] = CKEDITOR.instances['exit_admin_comments_editor'].getData();
            data['email_body'] = CKEDITOR.instances['exit_approval_email_editor'].getData();
            rpc.query({
                model: 'employee.exit.data',
                method: 'approve_revoke_employee_exit',
                args: [$(event.currentTarget).attr("data-id"), data],
            }).then(function(result) {
                self.$el.find("#modalApproveEmployeesExitData").modal("hide");
                $.toast({
                    heading: 'Success',
                    text: 'Saved Successfully',
                    showHideTransition: 'slide',
                    icon: 'success',
                    position: 'top-right', 
                    loader: true,  
                    hideAfter : 5000, 
                    stack : 1,
                    loaderBg: '#FFB91D'  
                });
                self.$el.find("#modalApproveEmployeesExitData .employee_relieving_date_div").hide();
                if (CKEDITOR.instances.exit_admin_comments_editor){
                    CKEDITOR.instances['exit_admin_comments_editor'].destroy();
                }
                if (CKEDITOR.instances.exit_approval_email_editor){
                    CKEDITOR.instances['exit_approval_email_editor'].destroy();
                }
                self.$el.find('#action_employee_pending_exit_data').dataTable().fnDestroy();
                $(event.currentTarget).closest('tr').remove();
                self.$el.find('#action_employee_pending_exit_data').dataTable({paging: false,searching:false,responsive: true,info:false});
                self.update_card_data();
            });
        },
        
        click_approve_exit_row: function(event) {
            var self = this;
            self.$el.find("#modalApproveEmployeesExitData .employee_relieving_date_div").show();
            self.$el.find("#modalApproveEmployeesExitData #employee_relieving_date").val('');
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").removeClass("reject_save_exit_row");
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").addClass("save_approve_exit_row");
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").removeClass("save_approve_revoke_exit_row");
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").attr('data-id', $(event.currentTarget).attr("data-id"));
            self.$el.find("#modalApproveEmployeesExitData .save_exit_process_data").text('Approve');
            self.$el.find('#exit_admin_comments_editor').ckeditor({
                removePlugins: 'sourcearea',
                height: '315px',
                width:'100%',
                resize_enabled : false,
                removePlugins: 'pastefromword',
                forcePasteAsPlainText : false,
                basicEntities : true,
                entities : true,
                entities_latin : false,
                entities_greek : false,
                entities_processNumerical : false,
                fillEmptyBlocks : function (element) {return true;},
            });
            ajax.jsonRpc('/web/dataset/call', 'call', {
                model: 'employee.exit.data',
                method: 'get_exit_approval_email',
                args:[$(event.currentTarget).attr("data-id")],
            }).then(function (result) {
                if(result){
                    self.$el.find("#modalApproveEmployeesExitData #exit_approval_email_editor").val(result);
                    self.$el.find('#exit_approval_email_editor').ckeditor({
                        removePlugins: 'sourcearea',
                        height: '315px',
                        width:'100%',
                        resize_enabled : false,
                        removePlugins: 'pastefromword',
                        forcePasteAsPlainText : false,
                        basicEntities : true,
                        entities : true,
                        entities_latin : false,
                        entities_greek : false,
                        entities_processNumerical : false,
                        fillEmptyBlocks : function (element) {return true;},
                    });
                }
            }).guardedCatch(function(error, event) {
                console.log("Error: ", error)
            });
            self.$el.find("#modalApproveEmployeesExitData").modal("show");
            // console.log($(event.currentTarget).attr("data-id"));
            rpc.query({
                model: 'employee.exit.data',
                method: 'get_submitted_exit_data',
                args: [parseInt($(event.currentTarget).attr("data-id"))],
            }).then(function(result){
                var submitted_date = result[0]['submitted_datetime'];
                var expected_relieving_date = moment(new Date(submitted_date), "dd/mm/yyyy").add(session.notice_period_days, 'days').format('DD/MM/YYYY');
                // console.log(typeof(submitted_date), new Date(submitted_date), expected_relieving_date);
            self.$el.find(".date-picker").val(expected_relieving_date);
            self.$el.find(".date-picker").each(function() {
                $(this).datepicker({
                    format: 'dd/mm/yyyy',
                    autoclose: true,
                    todayBtn: "linked",
                    maxViewMode: 'years',
                });
            });
            });
        },

        click_init_calendar_icon: function(event){
            $(event.currentTarget).parent('a').siblings('input').focus();
            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
        },

        click_save_approve_exit_row: function(event) {
            var self = this;
            var data = {};
            data['relieving_date'] = self.$el.find("#modalApproveEmployeesExitData #employee_relieving_date").val();
            data['workflow_comments'] = CKEDITOR.instances['exit_admin_comments_editor'].getData();
            data['email_body'] = CKEDITOR.instances['exit_approval_email_editor'].getData();
            rpc.query({
                model: 'employee.exit.data',
                method: 'approve_employee_exit',
                args: [$(event.currentTarget).attr("data-id"), data],
            }).then(function(result) {
                self.$el.find("#modalApproveEmployeesExitData").modal("hide");
                $.toast({
                    heading: 'Success',
                    text: 'Saved Successfully',
                    showHideTransition: 'slide',
                    icon: 'success',
                    position: 'top-right', 
                    loader: true,  
                    hideAfter : 5000, 
                    stack : 1,
                    loaderBg: '#FFB91D'  
                });
                self.$el.find("#modalApproveEmployeesExitData .employee_relieving_date_div").hide();
                if (CKEDITOR.instances.exit_admin_comments_editor){
                    CKEDITOR.instances['exit_admin_comments_editor'].destroy();
                }
                if (CKEDITOR.instances.exit_approval_email_editor){
                    CKEDITOR.instances['exit_approval_email_editor'].destroy();
                }
                self.$el.find('#action_employee_pending_exit_data').dataTable().fnDestroy();
                $(event.currentTarget).closest('tr').remove();
                self.$el.find('#action_employee_pending_exit_data').dataTable({paging: false,searching:false,responsive: true,info:false});
                self.update_card_data();
                self.$el.find(".employee_exitss_submitted").trigger('click');
            });
        },

    });
    
    var hr_xploria_hrms_employee_overview_dashboard = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            self.EmployeeProfileId = false;
            self.employeeLeaveData = [];
            self.employeeBirthdayData = [];
            self.employeeWorkAnniversaryData = [];
        },

        events: {
			'click .view_full_holiday_list':'view_full_holiday_list',
			'click .view_important_contact_list': 'click_important_contact_and_document_list',
			'click .send_birthday_wish_email' : 'send_birthday_wish_email',
            'click .send_anniversary_wish_email': 'send_anniversary_wish_email',
			'click .download_important_contacts_document' : 'download_important_contacts_document',
			'click .view_separateViewDocs' : 'click_view_important_contacts_document',
			'click .view_company_documents_list' : 'click_important_contact_and_document_list',
            'click .slideToggleBdayList' : 'click_slideToggleBdayList',
            'click .slideToggleWorkAnvList': 'click_slideToggleWorkAnvList',

			'click .open_leave_form' : 'navigate_to_leave_screen',
			'click .open_wfh_form' : 'navigate_to_wfh_screen',
			'click .navigate_leave_tree_view' : 'navigate_to_leave_screen',
			'click .edit_employee_profile' : 'edit_employee_profile',
			'click .additional_link' : 'toggle_additional_link',
			'click .event_gallery_img' : 'click_event_gallery_img',
			'click .view_full_event_list' : 'view_full_event_list',
			'click .gallery_image_col':'click_event_gallery_img',

			'click .generate_recent_payslip': 'click_generate_recent_payslip',

			'click .view_reimbursement': 'click_view_reimbursement',
			'click .appraisal_communication_link': 'click_appraisal_communication_link',
//			'click .create_reimbursement': 'click_create_reimbursement',
            'click .pf_summary': 'click_pf_summary',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            rpc.query({
                model: 'employee.profile',
                method: 'get_employee_overview_dashboard_data',
                args: [self.EmployeeProfileId],
            }).then(function(result) {
				$('.important_contact_li').show();
				$('.headerKeyAttributes').empty().append(QWeb.render('ImportantContactTemplate',{ 'session': session}));
				$('.headerKeyAttributes').attr('style','display:none !important;')
				var employee_profile_overview_data = result['employee_profile_obj'];
				self.EmployeeProfileId = result['employee_profile_id'];
				self.employeeLeaveData = result['employee_leave_details'];
				self.employeeBirthdayData = result['employee_birthday_wish_details'];
                self.employeeWorkAnniversaryData = result['employee_work_anniversary_details'];
				self.$el.append(QWeb.render('XploriaHRMSEmployeeOverviewDashboard',
                {'data':employee_profile_overview_data,'holidayDatas':result['employee_holiday_list'],
                'companyAnnouncement':result['company_announcements'],'today_birthday_email_list':self.employeeBirthdayData,
                'todayBdayDatas':self.employeeBirthdayData && self.employeeBirthdayData.length > 0 ?self.employeeBirthdayData[0]['today_birthday_list'] ? self.employeeBirthdayData[0]['today_birthday_list']  : [] : [] ,
                'upcomingBdayDatas':self.employeeBirthdayData && self.employeeBirthdayData.length > 0 ? self.employeeBirthdayData[0]['upcoming_birthday_list'] ? self.employeeBirthdayData[0]['upcoming_birthday_list'] : [] : [] ,
                'company_documents':result['company_documents'],
                'gallery_details': result['event_gallery']}
                ));
                //console.log('upcoming_bday_list : ',self.employeeBirthdayData[0]['upcoming_birthday_list']);
                if(result['employee_profile_obj']['status'] == "Approved"){
                    self.$el.find('.generate_recent_payslip').removeClass("disabled");
                    self.$el.find(".generate_recent_payslip" ).removeClass( "disabled_card_links" );
                    self.$el.find(".generate_recent_payslip" ).addClass( "card_links" );
                    self.$el.find('.pf_summary').removeClass("disabled");
                    self.$el.find(".pf_summary" ).removeClass( "disabled_card_links" );
                    self.$el.find(".pf_summary" ).addClass( "card_links" );
                }
                else{
                    self.$el.find('.generate_recent_payslip').addClass("disabled");
                    self.$el.find( ".generate_recent_payslip" ).removeClass( "card_links" );
                    self.$el.find( ".generate_recent_payslip" ).addClass( "disabled_card_links");
                    self.$el.find('.pf_summary').addClass("disabled");
                    self.$el.find( ".pf_summary" ).removeClass( "card_links" );
                    self.$el.find( ".pf_summary" ).addClass( "disabled_card_links");
                }
                self.$el.find(".carousel-inner .carousel-item:first-child").addClass("active")
                self.$el.find("#copyrights_year").text(new Date().getFullYear());
                if('today_work_anniversary_list' in self.employeeWorkAnniversaryData){
                    self.render_work_anniversary_status(self.employeeWorkAnniversaryData);
                }
                if('is_today_employee_work_anniversary' in self.employeeWorkAnniversaryData && self.employeeWorkAnniversaryData['is_today_employee_work_anniversary']){
                    self.$el.find('.anniversary_profile_ribbon_div').show();
                    if(!self.employeeBirthdayData || !self.employeeBirthdayData.length > 0 || !self.employeeBirthdayData[0]['is_today_logged_in_user_bday']){
                        setTimeout(function () {
                            try{
                                var myModal = new bootstrap.Modal($('#modalBdayAutoSlider'), { keyboard: true });
                            } catch(e) {
                                myModal = undefined;
                            }
                            if(myModal){
                                $('#modalBdayAutoSlider #birthday_person_name').text(session.name);
                                myModal.show();
                            }
                        }, 1500);

                        // var swiper = new Swiper(".onBoardingSlider", {
                        //     speed: 600,
                        //     parallax: true,
                        //     pagination: {
                        //         el: ".swiper-pagination",
                        //         clickable: true,
                        //     },
                        //     navigation: {
                        //         nextEl: ".swiper-button-next",
                        //         prevEl: ".swiper-button-prev",
                        //     },
                        //     });
                            $('#modalBdayAutoSlider img').attr('src',"hr_xploria/static/src/img/workAnvWish.png");
                            $('#modalBdayAutoSlider .text').append("<h1>Happy Work Anniversary!</h1><p>I hope you have a wonderful work anniversay</p>");
                    }
                }
                if(self.employeeBirthdayData && self.employeeBirthdayData.length > 0){
					if(self.employeeBirthdayData[0]['is_today_logged_in_user_bday']){
						self.$el.find('.birthday_profile_ribbon_div').show();
						self.render_birthday_card_data(self.employeeBirthdayData[0]['today_birthday_list']);
						setTimeout(function () {
                            try{
	                            var myModal = new bootstrap.Modal($('#modalBdayAutoSlider'), { keyboard: true });
                            } catch(e) {
                                myModal = undefined;
                            }
                            if(myModal){
                                $('#modalBdayAutoSlider #birthday_person_name').text(session.name);
	                            myModal.show();
                            }
	                    }, 1500);

		                // var swiper = new Swiper(".onBoardingSlider", {
		                //     speed: 600,
		                //     parallax: true,
		                //     pagination: {
		                //         el: ".swiper-pagination",
		                //         clickable: true,
		                //  },
		                //  navigation: {
		                //       nextEl: ".swiper-button-next",
		                //       prevEl: ".swiper-button-prev",
		                //     },
		                //   });
                          $('#modalBdayAutoSlider .text').append("<h1>Happy Birthday!</h1><p>I hope you have a wonderful birthday</p>");
					}
					else{
						self.render_birthday_card_data(self.employeeBirthdayData[0]['today_birthday_list']);
					}

					/*if(!(self.employeeBirthdayData[0]['is_today_logged_in_user_bday'])){
						self.$el.find('.BirthdayWishDiv').hide();
						self.render_birthday_card_data(self.employeeBirthdayData[0]['today_birthday_list']);
					}
					else{
						self.$el.find('.QuotesDiv').hide();
						self.$el.find('.BirthdayWishDiv').show();
						self.$el.find('.dashboard_top_cover').attr('style','background-image: url(hr_xploria/static/src/img/birthday_wish_template.jpg) !important;')
						self.render_birthday_card_data(self.employeeBirthdayData[0]['today_birthday_list']);
					}*/
                }
                else{
					self.render_birthday_card_data([]);
				}
                if(self.employeeWorkAnniversaryData && ['is_today_employee_work_anniversary'] in self.employeeWorkAnniversaryData){
                    if(self.employeeBirthdayData[0] && self.employeeBirthdayData[0] && ['is_today_logged_in_user_bday'] in self.employeeBirthdayData[0]){
                        if(self.employeeWorkAnniversaryData['is_today_employee_work_anniversary'] && self.employeeBirthdayData[0]['is_today_logged_in_user_bday']){
                            self.$el.find('.birthday_profile_ribbon_div').hide();
                            self.$el.find('.anniversary_profile_ribbon_div').hide();
                            self.$el.find('.birthday_anniversary_profile_ribbon_div').show();
                            $('#modalBdayAutoSlider img').attr('src',"hr_xploria/static/src/img/workAnvWish.png");
                            $('#modalBdayAutoSlider .text').empty().append("<h3>Happy Work Anniversary and Birthday</h3><p>I hope you have a wonderful day</p>");
                        }
                    }
                }
                /////////
                ajax.jsonRpc('/web/dataset/call', 'call', {
                    model: 'employee.profile',
                     method: 'get_employee_image',
                     args:[self.EmployeeProfileId],
                }).then(function (result) {
					if(result){
						if (result.image) {
							self.$el.find('.employee_profile_image').removeAttr('src');
                            self.$el.find('.employee_profile_image').attr('src', "data:image/png;base64," + result.image);
                        }
					}
                }).guardedCatch(function(error, event) {
                    console.log("Error: ", error)
                });

	            setTimeout(function(){
	            self.render_leave_status_chart(self.employeeLeaveData);
	            }, 300);
                self.click_slideToggleBdayList();
	            $('[data-bs-toggle="tooltip"]').each(function() {
                    var options = {html: true, title: $(this).attr('ttitle')};
                    $(this).tooltip(options);
                });
            });
        },

        render_birthday_card_data : function(employeeBdayData){
			var self = this;
			self.$el.find('.wish_other_employee_birthday_div').attr('style','background-color: aliceblue !important;');
			self.$el.find('.employe_preview_card_header').attr('style','min-height:345px !important;')
			if(employeeBdayData && employeeBdayData.length > 2){
				self.$el.find('.wish_other_employee_birthday').text(employeeBdayData[0]['name']+' and '+((employeeBdayData.length)-1)+' others have birthdays today. Convey Your Wish by sending your message to them.')
			}
			else if(employeeBdayData && (employeeBdayData.length > 0 && employeeBdayData.length < 3)){
				var connecting_word = employeeBdayData.length == 2 ? ' and '+((employeeBdayData.length)-1)+' have birthdays today.' : ' celebrates birthday today.';
				self.$el.find('.wish_other_employee_birthday').text(employeeBdayData[0]['name']+connecting_word+' Convey your wish by sending your message to them.')
			}
			else{
				self.$el.find('.wish_other_employee_birthday_div').empty().append(QWeb.render('NoBdayDataTemplate',{}))
				self.$el.find('.wish_other_employee_birthday_div').attr('style','background-color: white !important;');
			}
		},

        render_work_anniversary_status: function(employeeWorkAnniversaryData){
            var self = this;
            var today_work_Anv_data = employeeWorkAnniversaryData['today_work_anniversary_list'];
            self.$el.find('.wish_other_employee_work_year_anniversary_div').attr('style','background-color: aliceblue !important; padding:1em !important;');
			self.$el.find('.employe_preview_card_header').attr('style','min-height:345px !important;')

			if(today_work_Anv_data && today_work_Anv_data.length > 2){
				self.$el.find('.wish_other_employee_work_year_anniversary').text(today_work_Anv_data[0]['name']+' and '+((today_work_Anv_data.length)-1)+' others have birthdays today. Convey Your Wish by sending your message to them.')
			}
			else if(today_work_Anv_data && (today_work_Anv_data.length > 0)){
                var connecting_word = today_work_Anv_data.length == 2 ? ' and '+((today_work_Anv_data.length)-1)+' are celebrating their work anniversaries today.' : ' celebrates work anniversary today.';
				self.$el.find('.wish_other_employee_work_year_anniversary').text(today_work_Anv_data[0]['name']+connecting_word+' Convey your wish by sending your message to them.')
			}
			else{
				self.$el.find('#todayWorkAnvData').empty().append('No One Celebrating their Work Anniversary today');
                self.$el.find('#todayWorkAnvData').attr('style',"margin-top: 3px !important;font-size:14px;font-weight:normal;");
                self.$el.find('#todayWorkAnvData').attr('class',"empty_data_message ml-3");
                self.$el.find('.wish_other_employee_work_year_anniversary_div').attr('style','background-color: white !important; padding: 0px !important;');
			}
            self.$el.find('#upcomingWorkAnvList').append(QWeb.render('NoWorkAnniversaryDataTemplate',{'upcomingWorkAnvDatas':employeeWorkAnniversaryData['upcoming_work_anniversary_list'],}))
			self.$el.find('#upcomingWorkAnvList').attr('style','background-color: white !important;');
        },

        click_slideToggleBdayList: function(event){
            var self = this;
            var container = self.$el.find('.slideToggleBdayList').parent('.slideToggleBdayListContainer');
            if(container.hasClass('up')){
                container.removeClass('up');
                container.addClass('down');
                self.$el.find('.slideToggleBdayList i').removeClass('fa-arrow-up');
                self.$el.find('.slideToggleBdayList i').addClass('fa-arrow-down');
                container.find('.slideToggleBdayListBody').collapse('toggle');
                container.removeClass('right_corner_section_card');
                container.addClass('right_corner_section_card_down');

            }
            else if(container.hasClass('down')){
                container.removeClass('down');
                container.addClass('up');
                self.$el.find('.slideToggleBdayList i').removeClass('fa-arrow-down');
                self.$el.find('.slideToggleBdayList i').addClass('fa-arrow-up');
                container.find('.slideToggleBdayListBody').collapse('toggle');
                container.addClass('right_corner_section_card');
                container.removeClass('right_corner_section_card_down');

                container = $('.slideToggleWorkAnvList').parent('.slideToggleWorkAnvListContainer');
                if(container.hasClass('up')){
                    container.removeClass('up');
                    container.addClass('down');
                    self.$el.find('.slideToggleWorkAnvList i').removeClass('fa-arrow-up');
                    self.$el.find('.slideToggleWorkAnvList i').addClass('fa-arrow-down');
                    container.find('.slideToggleWorkAnvListBody').collapse('toggle');
                    container.removeClass('right_corner_section_card');
                    container.addClass('right_corner_section_card_down');
                }
            }
        },

        click_slideToggleWorkAnvList: function(event){
            var self = this;
            var container = self.$el.find('.slideToggleWorkAnvList').parent('.slideToggleWorkAnvListContainer');
            if(container.hasClass('up')){
                container.removeClass('up');
                container.addClass('down');
                self.$el.find('.slideToggleWorkAnvList i').removeClass('fa-arrow-up');
                self.$el.find('.slideToggleWorkAnvList i').addClass('fa-arrow-down');
                container.find('.slideToggleWorkAnvListBody').collapse('toggle');
                container.removeClass('right_corner_section_card');
                container.addClass('right_corner_section_card_down');

            }
            else if(container.hasClass('down')){
                container.removeClass('down');
                container.addClass('up');
                self.$el.find('.slideToggleWorkAnvList i').removeClass('fa-arrow-down');
                self.$el.find('.slideToggleWorkAnvList i').addClass('fa-arrow-up');
                container.find('.slideToggleWorkAnvListBody').collapse('toggle');
                container.addClass('right_corner_section_card');
                container.removeClass('right_corner_section_card_down');

                container = $('.slideToggleBdayList').parent('.slideToggleBdayListContainer');
                if(container.hasClass('up')){
                    container.find('.slideToggleBdayListBody').collapse('toggle');
                    container.removeClass('up');
                    container.addClass('down');
                    self.$el.find('.slideToggleBdayList i').removeClass('fa-arrow-up');
                    self.$el.find('.slideToggleBdayList i').addClass('fa-arrow-down');
                    container.removeClass('right_corner_section_card');
                    container.addClass('right_corner_section_card_down');
                }
            }
        },

        render_leave_status_chart : function(employeeLeaveData){
			var self = this;
			$('.badge_count').show();
			if(employeeLeaveData && employeeLeaveData['submitted_count'] != 0){
				$('.SubmittedLeavesCountValue').text(employeeLeaveData['submitted_count']);
				$('.pendingApprovalLeavePercentage').text(((employeeLeaveData['pending_approval_count']/employeeLeaveData['submitted_count'])*100).toFixed(0)+'%');
				$('.pendingApprovalLeaveChartValue').text(employeeLeaveData['pending_approval_count'].toString()+"/"+employeeLeaveData['submitted_count'].toString());
				$('.pending_approval_count').text(employeeLeaveData['pending_approval_count']);
				$('.approvedLeavePercentage').text(((employeeLeaveData['approved_count']/employeeLeaveData['submitted_count'])*100).toFixed(0)+'%');
				$('.approvedLeaveChartValue').text(employeeLeaveData['approved_count'].toString()+"/"+employeeLeaveData['submitted_count'].toString());
				$('.approval_count').text(employeeLeaveData['approved_count']);
				$('.rejectedLeavePercentage').text(((employeeLeaveData['rejected_count']/employeeLeaveData['submitted_count'])*100).toFixed(0)+'%');
				$('.rejectedLeaveChartValue').text(employeeLeaveData['rejected_count'].toString()+"/"+employeeLeaveData['submitted_count'].toString());
				$('.rejected_count').text(employeeLeaveData['rejected_count']);
			}
			else{
				$('.badge_count').hide();
			}
            $(".pittyChart .donut").peity("donut", {
                width: "64",
                height: "64"
            });
		},

		navigate_to_leave_screen: function(event) {
            var self = this;
            var tagName = 'hr.xploria.employee.leave.form.view';
            if($(event.currentTarget).hasClass('navigate_leave_tree_view')){
				tagName = 'hr.xploria.employee.leave.tree.view';
			}
            self.do_action({
                'type': 'ir.actions.client',
                'tag': tagName,
                'target': 'current',
                'fromScreen' : 'hr.xploria.hrms.employee.overview.dashboard',
                'is_create': $(event.currentTarget).hasClass('navigate_leave_tree_view') ? false : true,
                //'id': self.form_action_id,
            });
            self.destroy();
        },

        navigate_to_wfh_screen: function(event) {
            var self = this;
            var tagName = 'hr.xploria.employee.leave.form.view';
            if($(event.currentTarget).hasClass('navigate_leave_tree_view')){
				tagName = 'hr.xploria.employee.leave.tree.view';
			}
            self.do_action({
                'type': 'ir.actions.client',
                'tag': tagName,
                'target': 'current',
                'fromScreen' : 'hr.xploria.hrms.employee.overview.dashboard',
                'is_create': $(event.currentTarget).hasClass('navigate_leave_tree_view') ? false : true,
                'isWFH': true,
            });
            self.destroy();
        },

        edit_employee_profile: function(event){
			var self = this;
            sessionStorage.setItem('employee_profile_id', JSON.stringify({
                "id": parseInt(self.EmployeeProfileId)
            }));
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.candidate.profile.form.view',
                'target': 'current',
                'form_id': parseInt(self.EmployeeProfileId),
                'fromScreen' : 'hr.xploria.hrms.employee.overview.dashboard',
                //'id': self.form_action_id,
            });
            self.destroy();
		},

		view_full_event_list : function(event){
			var self = this;
			rpc.query({
				model: 'employee.profile',
				method: 'get_all_events_gallery',
				args: [],
			}).then(function(result) {
				if(result){
					self.$el.find('#holidayListModal').modal('show');
					self.$el.find('#holidayListModal').find('.modal-title').text('')
					self.$el.find('#holidayListModal').find('.modal-title').text('Events Gallery');
					self.$el.find("#holidayListModal").find('.modal-body').empty().append(QWeb.render('allEventGalleryPopupTemplate', {'datas':result['event_gallery']}));
				}
			});
		},

		click_event_gallery_img: function(event){
			var self = this;
			rpc.query({
				model: 'event.details',
				method: 'get_event_gallery_data',
				args: [{'header_id':parseInt($(event.currentTarget).attr('data_id'))}],
			}).then(function(result) {
				if(result){
					self.$el.find('#eventGalleryModal').modal('show');
					self.$el.find('#eventGalleryModal').find('.modal-title').text('')
					self.$el.find('#eventGalleryModal').find('.modal-title').text($(event.currentTarget).attr('title'));
					self.$el.find("#eventGalleryModal").find('.modal-body').empty().append(QWeb.render('eventGalleryPopupTemplate', {'datas':result}));
				}
			});
		},

		click_generate_recent_payslip: function(event){
			var self = this;
            var ids = [];
            if(!self.$el.find(".generate_recent_payslip").hasClass("disabled")){
                ids.push($(event.currentTarget).attr('id'));
                self.do_action({
                    'type': 'ir.actions.act_url',
                    'url': '/download_latest_employee_payslips_data?employee_id='+self.EmployeeProfileId,
                    'nodestroy': true,
                    'target': 'current',
                    'employee_id': self.EmployeeProfileId,
                });
            }
		},

        click_pf_summary: function(event){
            var self = this;
            if(!self.$el.find(".pf_summary").hasClass("disabled")){
                rpc.query({
                    model: 'employee.payslip.data',
                    method: 'get_pf_summary',
                    args: [parseInt(self.EmployeeProfileId)],
                }).then(function(result) {
                    self.$el.find('#modalViewEmployeePfSummanryData').modal('show');
                    var header = ["Month/Year", "Amount"];
                    var table = dict_table_generator(header, result['data'], result['keys'], 'action_pf_summary_data');
                    self.$el.find('#modalViewEmployeePfSummanryData .modal-body').empty().append('<table id="action_pf_summary_data" class="table table-hover position-relative">' + table + '</table>');
                    self.$el.find('#modalViewEmployeePfSummanryData .modal-body #action_pf_summary_data').dataTable({paging: false,searching:false,responsive: true,info:false,columnDefs: [{ targets: [1], className: "text-right" },]});
                })
            }
        },

		click_view_reimbursement: function(event){
		    var self = this;
		    self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.employee.reimbursement.tree.view',
                target: 'current',
                'fromScreen' : 'hr.xploria.hrms.employee.overview.dashboard',
            });
		},

		click_appraisal_communication_link: function(event){
			var self = this;
            sessionStorage.setItem('employee_profile_id', JSON.stringify({
                "id": parseInt(self.EmployeeProfileId)
            }));
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.candidate.profile.form.view',
                'target': 'current',
                'form_id': parseInt(self.EmployeeProfileId),
                'fromScreen' : 'hr.xploria.hrms.employee.overview.dashboard',
                'goToTab': 'appraisal_info_details_nav_item_icon_label'
                //'id': self.form_action_id,
            });
            self.destroy();
		},

		click_create_reimbursement: function(event){
		    var self = this;
		    var employee_id = parseInt(session.employee_id);
		    self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.employee.reimbursement.popup.view',
                name: 'Add Reimbursement Data',
                target: 'new',
                employeeId: employee_id,
                reimbursementId: false,
            },{'on_close':function(e){
                self.start();
			}}).then(function(){
                $(".o_technical_modal.show").addClass("reimbursement_modal");
                $(".o_technical_modal.show.reimbursement_modal").find(".modal-dialog").addClass("modal-xl").removeClass("modal-lg");
                $(".reimbursement_modal").find(".o_action").removeClass("o_action");
            });
		},

		toggle_additional_link : function(event){
			var self = this;
			if($(event.currentTarget).hasClass('show_additional_link')){
				$(event.currentTarget).text('Show Less')
				$(event.currentTarget).removeClass('show_additional_link')
				$(event.currentTarget).addClass('hide_additional_link')
				$(event.currentTarget).parent('div.row').find('.addional_card_links').show();
			}
			else{
				$(event.currentTarget).text($(event.currentTarget).attr('data_count')+' More...')
				$(event.currentTarget).removeClass('hide_additional_link')
				$(event.currentTarget).addClass('show_additional_link')
				$(event.currentTarget).parent('div.row').find('.addional_card_links').hide();
			}
		},
		
		download_important_contacts_document : function(event){
			var self = this;
            self.do_action({ 
                'type': 'ir.actions.act_url', 
                'url': '/download_important_contact_document?id='+parseInt($(event.currentTarget).attr('id')), 
                'nodestroy': true, 
                'target': 'current',
            });
		},
		
		click_view_important_contacts_document : function(event) {
			var self = this;
			var currentEle = $(event.currentTarget);
			var modelName = '';
			var fileNameAttr = '';
			var restrictDownload = false;;
			var args = {};
			if(currentEle.attr('model') == 'candidate.supporting.documents' || currentEle.attr('model') == 'employee.supporting.documents'){
				modelName = 'company.important.contacts',
				args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'document_file'};
			}
			else{
				modelName = 'company.documents';
				restrictDownload = true;
				args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'document_file'};
			}
			fileNameAttr = currentEle.hasClass('view_separateViewDocs') ? 'file_name' : 'data_file_name';
			var queryParams = restrictDownload ? '#toolbar=0' : '#toolbar=1';
			if ($(event.currentTarget).attr('data') == undefined || $(event.currentTarget).attr('data') == 'false') {
				rpc.query({
					model: modelName,
					method: 'get_document_file_data',
					args: [args],
				}).then(function(result) {
					currentEle.attr('data', result['attachment_data']);
					if (currentEle.attr(fileNameAttr).trim().split('.').at(-1) == 'pdf') {
						var data_file = currentEle.attr('data');
						self.$el.find('#modalViewDoc').modal('show');
						self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
						self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
						self.$el.find('#modalViewDoc html').attr('style','user-select:none !important;')
						
						self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
					} else {
						var data_file = currentEle.attr('data');
						self.$el.find('#modalViewDoc').modal('show');
						self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
						self.$el.find('#modalViewDoc .embed_data_exp_img').show();
						self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
					}
				});
			} else {
				// console.log('File Name = ',$(event.currentTarget).attr(fileNameAttr).trim().split('.').at(-1))
				if ($(event.currentTarget).attr(fileNameAttr).trim().split('.').at(-1) == 'pdf') {
					var data_file = currentEle.attr('data');
					self.$el.find('#modalViewDoc').modal('show');
					self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
					self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
					self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
				} else {
					var data_file = currentEle.attr('data');
					self.$el.find('#modalViewDoc').modal('show');
					self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
					self.$el.find('#modalViewDoc .embed_data_exp_img').show();
					self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
				}
			}
		},
		
		click_important_contact_and_document_list: function(event){
            var self = this;
            var method_name = '';
            var is_download_allowed = true;
            if($(event.currentTarget).hasClass('view_company_documents_list')){
				method_name = 'get_company_documents';
				is_download_allowed = false;
			}
			else{
				method_name = 'get_important_contacts';
			}
            rpc.query({
                model: 'employee.profile',
                method: method_name,
                args: [],
            }).then(function(result) {
				if(result['status']){
					var resultData = result['data'];
					$.each(resultData,function(index){
						resultData[index]['document_file_details'] = {
							'file_name':resultData[index]['document_file_name'],
							'file_size': formatBytes(resultData[index]['document_file_size'],2),
							'file_type': resultData[index]['document_file_name'].split('.').at(-1).trim(),
							'model':'employee.supporting.documents',
							'id':parseInt(resultData[index]['id'])
						}
					});
                    self.$el.find('#ImportantContactListAndDocumentModal').modal('show');
                    self.$el.find("#ImportantContactListAndDocumentModal").find('.modal-title').text(result['title']);
                    self.$el.find("#ImportantContactListAndDocumentModal").find('.modal-body').empty().append(QWeb.render('ImportantContactsandDocuments', {'data':resultData, session: session, 'is_download_allowed':is_download_allowed}));
                }
                else {
                    $.toast({
                        heading: 'Warning',
                        text: result['error'],
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
                }
            });
        },
		
		view_full_holiday_list: function(event){
			var self = this;
			rpc.query({
                model: 'employee.profile',
                method: 'get_company_holiday_list',
                args: [self.EmployeeProfileId],
            }).then(function(result) {
				if(result['status']){
					var table = self.dict_table_generator(['Date','Day','Holiday Description'], result['data'], result['keys'], 'company_holiday_list');
					self.$el.find('#holidayListModal').modal('show');
					self.$el.find("#holidayListModal").find('.modal-title').text(result['title']);
					self.$el.find("#holidayListModal").find('.modal-body').empty().append('<table id="holiday_list" class="table table-hover position-relative" style="text-align:left !important;">'+table+'</table>');
				}
				else {
                    $.toast({
                        heading: 'Warning',
                        text: result['error'],
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
                }
			});
		},
		
		send_birthday_wish_email: function(event){
            var self = this;
            // console.log('Email to : ',self.$el.find('.todayBdayEmailList').attr('bday_email_list'));
            self.do_action({
                type: 'ir.actions.client',
                tag: "send.email.general.purpose",/*"send.email.template",*/
                name: 'Birthday Wish',
                target: 'new',
                email_to: self.$el.find('.todayBdayEmailList').attr('bday_email_list'),
                employeeId: self.EmployeeProfileId,
                showEmailTemplate: false,
                showEmailCC : false,
                emailSubject : 'Birthday Greetings from ' + session.name +'!!!',
                showEmailToDpd : true,
                reply_to: true,
                dependent_value : 'birthday_wish',
            }).then(function(res){
                $(".o_technical_modal.show").addClass("send_email_modal");
                $(".send_email_modal").find(".modal-dialog").attr('style','max-width:70% !important')
            });
        },

        send_anniversary_wish_email: function(event){
            var self = this;
            self.do_action({
                type: 'ir.actions.client',
                tag: "send.email.general.purpose",/*"send.email.template",*/
                name: 'Work Anniversary Wish',
                target: 'new',
                email_to: self.employeeWorkAnniversaryData['work_anv_email_list'],
                employeeId: self.EmployeeProfileId,
                showEmailTemplate: false,
                showEmailCC : false,
                showEmailToDpd : true,
                reply_to: true,
                emailSubject : 'Anniversary Greetings from ' + session.name +'!!!',
                dependent_value : 'work_anniversary_wish',
            }).then(function(res){
                $(".o_technical_modal.show").addClass("send_email_modal");  
                $(".send_email_modal").find(".modal-dialog").attr('style','max-width:70% !important')
            });
        },

		dict_table_generator: function(hearder,body,keys,source){
			 var body_rows="",hearder_row="";
			 var padding=hearder.length;
			 var header_len = 0;
			 hearder.forEach(function(i,e){
			 	hearder_row+="<th>"+i+"</th>";
			 	header_len += 1;
			 });
			 body.forEach(function(row,i){
			 	var body_row="";
			 	for(var i=0;i<padding;i++){
					if(source=='action_assignment_employee_admin_profile_card_table'){
						if(i==0){
							body_row+=`<td style='padding-left:22px !important;'><input style="position: relative;" id="assignment_employee_id" class="form-check-input actions_select_input m-0" data-id=`+row['id']+` type="checkbox"/></td>`;}
						else if (i == 1) {
                            body_row += "<td class='open_employee_admin_profile' emp_id='"+row['id']+"' style='text-decoration: underline;cursor: pointer;'>" + row['employee_internal_id'] + "</td>";
                        }
                        else if(i == 4){
							body_row+="<td style='width: 12% !important;text-overflow: ellipsis;overflow: hidden;max-width: 120px;white-space: nowrap;'>"+row[keys[i-1]]+"</td>";
						}
                        else if(i == 9){
                            body_row += "<td style='padding-left:35px;'><a href='javascript:;' data-bs-toggle= 'tooltip' data-bs-placement='top' ttitle='Days: "+row[keys[9]]+"' style='cursor:default;'><i class='evi-alarm-clock-alt "+row[keys[10]]+"'></i></a></td>"
                        }
                        else{
							body_row+="<td>"+row[keys[i-1]]+"</td>";}
			 		}
					else if(source=='action_employee_admin_profile_card_table'){
						if (i == 0) {
		            		body_row += "<td class='open_employee_admin_profile' emp_id='"+row[keys[7]]+"' style='text-decoration: underline;cursor: pointer;'>" + row['employee_internal_id'] + "</td>";
		            	}
		            	else if(i == 7){
							body_row += "<td style='padding-left:35px;'><a href='javascript:;' data-bs-toggle= 'tooltip' data-bs-placement='top' ttitle='Days: "+row[keys[8]]+"' style='cursor:default;'><i class='evi-alarm-clock-alt "+row[keys[9]]+"'></i></a></td>"
						}
						else{
							body_row+="<td>"+row[keys[i]]+"</td>";}
			 		}
			 		else{
						body_row+="<td>"+row[keys[i]]+"</td>";}
			 		}
		 		body_rows+="<tr  >"+body_row+"</tr>";
	 		});
	 		if(body_rows ==  ''){
                body_rows += `<tr><td style="text-align:center;" colspan=`+header_len+`>No Data Availble</td></tr>`
            }
			 var table="<thead>" +hearder_row+"</thead>" +
			 		"<tbody>"+body_rows+"</tbody>";
			 return table;
		 },
        
     });
     
     var send_email_to_candidate = AbstractAction.extend({
		events:{
			'change .email_template_category' : 'load_templates',
			'change .email_template' : 'load_template_data',
			'click .preview_email_attach' : 'download_email_attachment',
			'change .file_input': 'file_upload_change',
			'click .delete_row':'click_delete_row',
			'click .cancel_email' : 'close_email',
			'click .send_email' : 'send_mail_candidate',
			'change .employeeEmailAttachmentsClass': 'changeEmployeeEmailAttachments',
			'dragenter #EmployeeEmailAttachmentsLabel': 'dragPreventDefault',
            'dragover #EmployeeEmailAttachmentsLabel': 'dragPreventDefault',
            'drop #EmployeeEmailAttachmentsLabel': 'dragPreventDefault',
            'click .delete_employee_email_attachments':'click_delete_invite_file',
		},
		init:function(parent,options){
			this._super(parent, options);
			this.employeeId =options.employeeId;
			this.experienceId = options.experienceId || false;
			this.educationId = options.educationId || false;
			this.recordType = options.recordType;
			this.email_to = options.email_to;
			this.emailCCTags = [];
			this.email_attachments_count_limit = 2;
		},
		start:function(){
			var self=this;
			self.dpds = [{
                    'model': 'employee.profile',
                    'fields': ["id", "email"],
                    'filter': 'email',
                    'operator': 'ilike',
                    'elementId': '#email_to',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                },
            ];
			rpc.query({
		        model: 'employee.mail.correspondence',
		        method: 'get_template_details',
		        args: [self.employeeId,self.recordType],     
				}).then(function(result){
					self.$el.empty();
					var pager = $(QWeb.render('send_candidate_email',{'result':result,'record_type':self.recordType,'session':session}))
					 self.$el.append(pager)
					 //self.$el.find('#email_to').val(self.email_to);
					 //self.$el.find('#email_to').attr("disabled", "true");
					 self.$el.find('#email_subject').val('Birthday Greetings !!!');
					 self.$el.find('.email_template_category,.email_template').select2({dropdownParent: self.$el.find('.email_template_category,.email_template').closest('.modal-content')}); 
					 self.$el.find('#email_body').ckeditor({removePlugins: 'sourcearea',
								    height: '225px',
				                    width:'100%',
				                    resize_enabled : false,
				                    removePlugins: 'pastefromword',
						        	forcePasteAsPlainText : false,
						        	basicEntities : true,
						        	entities : true,
						        	entities_latin : false,
						        	entities_greek : false,
						        	entities_processNumerical : false,
						        	fillEmptyBlocks : function (element) {return true;},
					});
					self.email_attachments_count_limit = result['email_attachment_file_count_limit'];
				});
				setTimeout(function(){
	            	self.dpd_load(self.data);
				}, 500);
				$('[data-bs-toggle="tooltip"]').each(function() {
                    var options = {html: true, title: $(this).attr('ttitle'),trigger: 'hover'};
                    $(this).tooltip(options);
                });
		},
		
		load_templates  : function(e){
			var self = this;
			var template_category = $(e.currentTarget).val();
			rpc.query({
		        model: 'employee.mail.correspondence',
		        method: 'get_template_data',
		        args: [template_category],     
				}).then(function(result){
					//var batchObj=self.$el.find('select.email_template').empty();
					var new_option= new Option('Select', 0, true, true);
					self.$el.find('select.email_template').empty();
					self.$el.find('select.email_template').append(new_option);
					_.each(result,function(data){
						var new_option= new Option(data.text, data.id, false, false);
						self.$el.find('select.email_template').append(new_option)
	              	});
					self.$el.find('select.email_template').trigger('change');
				})
		},
		
		load_template_data : function(e){
			var self = this;
			var template_id = $(e.currentTarget).val();
			var data = self.get_data();
			if(template_id != "0"){
			rpc.query({
		        model: 'employee.mail.correspondence',
		        method: 'load_template_data',
		        args: [template_id, self.employeeId, data],     
				}).then(function(result){
					CKEDITOR.instances['email_body'].setData(result['email_body']);
					self.$el.find("#email_body").val(result['email_body']);
					self.$el.find("#email_subject").val(result['email_subject']);
				})
			}
			else{
				CKEDITOR.instances['email_body'].setData('');
				self.$el.find("#email_body").val('');
				self.$el.find("#email_subject").val('');
			}
		},
		
	    file_upload_change:function(event){
	    	var current_ele=$(event.currentTarget)
	    	var selector=$(event.currentTarget).attr('id');
	    	var file_data_selector=$(event.currentTarget).data('file_data');
	    	var file_1 = event.target.files[0];
	    	
	    	if(file_1){
	    		const reader = new FileReader();
	    		reader.readAsDataURL(file_1);
	    		var fullPath =$(event.currentTarget).val()
	    		if (fullPath) {
	    		    var startIndex = (fullPath.indexOf('\\') >= 0 ? fullPath.lastIndexOf('\\') : fullPath.lastIndexOf('/'));
	    		    var filename = fullPath.substring(startIndex);
	    		    if (filename.indexOf('\\') === 0 || filename.indexOf('/') === 0) {
	    		        filename = filename.substring(1);
	    		    }
	    		    $(event.currentTarget).parent().parent().find('.file_name_input').val(filename)
	    		}
	             
	             reader.addEventListener("load", function () {
	            	    // convert image file to base64 string
	            	 //console.log(reader.result)
	            	 $(event.currentTarget).parent().parent().find('.file_name_input').attr('file_content',reader.result.split(',')[1])
	            	  }, false);
	    	}
	    },
	    
	    click_delete_row : function(e){
	    	$(e.currentTarget).parent().parent().remove();
	    },
	    
	    close_email : function(e){
	    	var self = this;
	    	self.do_action({
	  		  type: 'ir.actions.act_window_close',
			})
	    },
	    
	    trigger_enter: function(element){                
		     var e = $.Event("keyup");
		     if($('#email_cc').val().charAt($('#email_cc').val().length-1) != '>' || $('#email_cc').val().charAt($('#email_cc').val().length-1) != ',' ){
				e.which = 13;
			    e.keyCode = 13;
			    $(element).trigger(e);    
			}
			else{
				e.which = 8;
			    e.keyCode = 8;
			    $(element).trigger(e);    
			}
		      
		},
		
		click_delete_invite_file: function(event){
			$(event.currentTarget).parents('.emailAttachmentsContent').remove();
			$('.employee_email_attachment_warning').removeClass("text-danger");
        },
		
		dragPreventDefault: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
				self.changeEmployeeEmailAttachments(event, event.originalEvent.dataTransfer.files);
            }
        },
		
		changeEmployeeEmailAttachments: function(event,ipfiles=[]) {
			var self = this;
			var currentEle = $(event.currentTarget).parents('.email_template_div');
			currentEle.find('.employee_email_attachment_warning').show();
            currentEle.find(".employee_email_attachment_warning").removeClass("text-danger");
            
            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = currentEle.find('.employeeEmailAttachmentsClass').prop('files');
            }
            var total_length = currentEle.find('.emailAttachmentsContent').length + files.length;
            if(files.length != 0  && files.length <= parseInt(self.email_attachments_count_limit) && total_length <= parseInt(self.email_attachments_count_limit)){
				$.each(files, function (i) {
					var data = {};
            		var reg = /(.*?)\.(pdf|jpg|jpeg|png)$/i;
                    if(files[i].name.match(reg)){
						currentEle.find('.employee_email_attachment_warning').removeClass("text-danger");
						var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.max_file_upload_size) {
								currentEle.find('.emailAttachmentsDocRows').show();
								currentEle.find('.employee_email_attachment_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
			                    data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
			                    data['file_size'] = formatBytes(files[i].size,2);//files[i].size/1000;
			                    data['file'] =  upload.target.result.split(',')[1];
                                currentEle.find('.emailAttachmentsDocRowsUL').append(QWeb.render('emailAttachmentsDocs', {'res':data,'isDelVis':true}))
                            } 
                            else{
								currentEle.find('.employee_email_attachment_warning').addClass("text-danger");
                            }
                       }
                   }
                   else{
						currentEle.find('.employee_email_attachment_warning').addClass("text-danger");
					}
				});
			}
			else{
				currentEle.find('.employee_email_attachment_warning').addClass("text-danger");
            }
		},
	    
	    send_mail_candidate : function(e){
	    	var self = this;
	    	//self.trigger_enter('#email_cc');
	    	var data = self.get_data();
	    	var attachment_list =[];
	    	data['attachment']=[];
	    	var msg = self.validate_data();
	    	if(!msg){
	    		var attachments = self.$el.find('ul.emailAttachmentsDocRowsUL li.emailAttachmentsContent')
	        	_.each(attachments,function(attachment){
					if($(attachment).attr('file_name')){
	        			var file_dict ={}
	        			file_dict['file_content'] = $(attachment).attr('data');
	                	file_dict['file_name'] = $(attachment).attr('file_name');
	                	attachment_list.push(file_dict)
	        		}
	          	}).promise().done(function(){
	          	data['attachment']=attachment_list;
	          	rpc.query({
		        model: 'employee.mail.correspondence',
		        method: 'send_mail_candidate',
		        args: [data],     
				}).then(function(result){
					self.close_email();
					if(result){
                        $.toast({
                            heading: 'Success',
                            text: 'Email sent successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'  
                        });
					}
					else{
                        $.toast({
                            heading: 'Error',
                            text: 'Unable to send the email',
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'  
                        });
					}
				});
	          });
	    	}
	    	else{
                $.toast({
                        heading: 'Validation Error(s)',
                        text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+msg+'</ul></div>',
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000,
                        loaderBg: '#FFB91D'  
                    });
	    	}
	    },
	    
	    get_data : function(){
	    	var self = this;
	    	var data ={}
	    	data['email_to'] = self.$el.find('#email_to').val();
	    	//data['email_cc'] = self.$el.find('#email_cc').val();
	    	data['email_cc'] = self.emailCCTags;
	    	data['email_subject'] = self.$el.find("#email_subject").val();
	    	data['template'] = self.$el.find('select.email_template').val();
	    	data['email_body'] = self.$el.find('#email_body').val();
	    	data['employee_id'] = self.employeeId;
	    	data['education_id'] = self.educationId;
	    	data['employment_id'] = self.experienceId;
	    	data['recordType'] = self.recordType;
	    	return data;
	    },
	    
	    validate_data : function(){
	    	var self = this;
	    	var msg =""
	    	if(self.$el.find('#email_to').val().length == 0){
	    		msg += "<li>Please provide a To email address.</li>"
	    		self.$el.find('#email_to').addClass('border-danger');
	    	}
	    	else{
				self.$el.find('#email_to').removeClass('border-danger');
			}
	    	if(!self.$el.find('#email_subject').val().trim()){
	    		msg += "<li>Please provide a email subject.</li>"
	    		self.$el.find('#email_subject').addClass('border-danger');
	    	}
	    	else{
				self.$el.find('#email_subject').removeClass('border-danger');
			}
	    	if(!self.$el.find('#email_body').val().trim()){
	    		msg += "<li>Please provide a email body.</li>"
	    	}
	    	var body_html=self.$el.find('#email_body').val();
	    	var patt = /\{\{([^}]*)\}\}/gm;
			var patt_result = body_html.match(patt);
			if(patt_result){
				msg += "<li>Please fill "+patt_result+"</li>";
			}
	    	return msg;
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
                    //tags: true,
                    allowClear: true,
                    multiple : true,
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
                                current_field_id : dpd.elementId
                            }
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            //var index = 0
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
                }).on('select9:closing', function(e) {
                    setTimeout(function(){
	            		$('button.select9-selection__choice__remove').find('span').attr('aria-hidden',false);
	            		$('button.select9-selection__choice__remove').attr('style','font-size: 20px !important;font-weight: bold !important;color: darkred !important;');
					}, 100);
                });
            });
         },
		
	});
	
	var action_send_email = AbstractAction.extend({
		init:function(parent,options){
			this._super(parent, options);
			this.employeeId =options.employeeId;
			this.showEmailToDpd = options.showEmailToDpd ? true : false;
			this.showEmailCC = options.showEmailCC ? true : false;
			this.reply_to = options.reply_to ? true : false;
			this.showEmailTemplate = options.showEmailTemplate ? true : false;
			this.email_to = options.email_to;
			this.recordType = options.recordType || '';
			this.emailCCTags = [];
            this.emailSubject = options.emailSubject || '';
			this.email_attachments_count_limit = 2;
            this.dependent_value = options.dependent_value || '';
		},
		
		events:{
			'change .email_template_category' : 'load_templates',
			'change .email_template' : 'load_template_data',
			'change .EmailAttachmentsClass': 'changeEmailAttachments',
			'click .cancel_email' : 'close_email',
			'click .send_email' : 'send_mail_recipient',
			'dragenter #EmailAttachmentsLabel': 'dragPreventDefault',
            'dragover #EmailAttachmentsLabel': 'dragPreventDefault',
            'drop #EmailAttachmentsLabel': 'dragPreventDefault',
            'click .delete_employee_email_attachments':'click_delete_email_attachment_file',
		},
		
		start:function(){
			var self=this;
			if(self.showEmailToDpd){
				self.dpds = [{
	                    'model': 'employee.profile',
	                    'fields': ["id", "email"],
	                    'filter': 'email',
	                    'operator': 'ilike',
	                    'elementId': '#email_to',
	                    'event': ['keyup'],
	                    'sorting_field': ["id"],
                        'dependent_value': '',
	                },
	            ];
	            self.dpds[0].dependent_value = self.dependent_value
            }
            // console.log('dependent_value : ',self.dpds.dependent_value);
			rpc.query({
		        model: 'employee.mail.correspondence',
		        method: 'get_template_details',
		        args: [self.employeeId,self.recordType],     
				}).then(function(result){
					self.$el.empty();
					var pager = $(QWeb.render('send_email_template', {'result':result, 'showEmailToDpd':self.showEmailToDpd, 'session':session}))
					self.$el.append(pager);
					if(!(self.showEmailToDpd)){
						self.$el.find('#email_to').val(self.email_to);
					}
					if(!(self.showEmailCC)){
						self.$el.find('.emailFieldsDiv').remove(); //Birthday Template not required CC and Template Data
						self.$el.find('#email_subject').val(self.emailSubject);
					}
					self.$el.find('.email_template_category,.email_template').select9({dropdownParent: self.$el.find('.email_template_category,.email_template').closest('.modal-content')});
					self.$el.find('#email_body').ckeditor({removePlugins: 'sourcearea',
                        height: '315px',
                        width:'100%',
                        resize_enabled : false,
                        removePlugins: 'pastefromword',
                        forcePasteAsPlainText : false,
                        basicEntities : true,
                        entities : true,
                        entities_latin : false,
                        entities_greek : false,
                        entities_processNumerical : false,
                        fillEmptyBlocks : function (element) {return true;},
					});
					CKEDITOR.instances['email_body'].setData('');
					self.email_attachments_count_limit = result['email_attachment_file_count_limit'];
					if(self.recordType == 'termination'){
						self.$el.find('.email_template_category').trigger('change');	
					}
					//email_cc configuration
					if(self.$el.find('#email_cc') && self.$el.find('#email_cc').length){
					    var email_cc_regEx = new RegExp("^[a-zA-Z ][a-zA-Z0-9-.@ ]*$")
					    self.$el.find('#email_cc').bind('keyup blur', function(event) {
                            var this_val = $(this).val().replace(/,\s*$/, "");
                            if (event.keyCode==13 || event.type=='blur') {
                                var email_cc = '';
                                if(email_cc_regEx.test(this_val)){
                                    email_cc = [this_val];
                                } else {
                                    email_cc = this_val.split(',');
                                }
                                self.emailCCTags = [];
                                email_cc.forEach((element) => {
                                    if(element != ''){
                                        if(ValidateEmail(element)){
                                            $(this).attr('style','color:black !important;');
                                            self.emailCCTags.push(element);
                                        } else {
                                            $(this).attr('style','color:red !important;');
                                        }
                                    }
                                });
                            }
                        });
		            }
					setTimeout(function(){
		            	self.dpd_load(self.data);
					}, 500);
					$('[data-bs-toggle="tooltip"]').each(function() {
	                    var options = {html: true, title: $(this).attr('title'),trigger: 'hover'};
	                    $(this).tooltip(options);
	                });
				});
		},
		
		trigger_enter: function(element){                
		     var e = $.Event("keyup");
		     if($('#email_cc').val().charAt($('#email_cc').val().length-1) != '>' || $('#email_cc').val().charAt($('#email_cc').val().length-1) != ',' ){
				e.which = 13;
			    e.keyCode = 13;
			    $(element).trigger(e);    
			}
			else{
				e.which = 8;
			    e.keyCode = 8;
			    $(element).trigger(e);    
			}
		      
		},
		
		close_email : function(e){
	    	var self = this;
	    	self.do_action({
	  		  type: 'ir.actions.act_window_close',
			})
	    },
		
		click_delete_email_attachment_file : function(event){
			$(event.currentTarget).parents('.emailAttachmentsContent').remove();
			$('.employee_email_attachment_warning').removeClass("text-danger");
        },
        
        send_mail_recipient : function(e){
	    	var self = this;
	    	if(!(self.showEmailToDpd)){
	    		self.trigger_enter('#email_cc');
	    	}
	    	var data = self.get_data();
	    	var attachment_list =[];
	    	data['attachment']=[];
	    	data['is_birthday_wish_mail'] = self.showEmailToDpd ? true : false;
	    	var msg = self.validate_data();
	    	if(!msg){
	    		var attachments = self.$el.find('ul.emailAttachmentsDocRowsUL li.emailAttachmentsContent')
	        	_.each(attachments,function(attachment){
					if($(attachment).attr('file_name')){
	        			var file_dict ={}
	        			file_dict['file_content'] = $(attachment).attr('data');
	                	file_dict['file_name'] = $(attachment).attr('file_name');
	                	attachment_list.push(file_dict)
	        		}
	          	}).promise().done(function(){
	          	data['attachment']=attachment_list;
	          	rpc.query({
		        model: 'employee.mail.correspondence',
		        method: 'send_mail_candidate',
		        args: [data],     
				}).then(function(result){
					self.close_email();
					if(result){
                        $.toast({
                            heading: 'Success',
                            text: 'Email sent successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'  
                        });
					}
					else{
                        $.toast({
                            heading: 'Error',
                            text: 'Unable to send the email',
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'  
                        });
					}
				});
	          });
	    	} else {
                $.toast({
                    heading: 'Validation Error(s)',
                    text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+msg+'</ul></div>',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right', 
                    loader: true,  
                    stack : 1,
                    hideAfter : 5000,
                    loaderBg: '#FFB91D'  
                });
	    	}
	    },
		
		load_templates: function(e){
			var self = this;
			var template_category = $(e.currentTarget).val();
			rpc.query({
		        model: 'employee.mail.correspondence',
		        method: 'get_template_data',
		        args: [template_category],     
				}).then(function(result){
					var new_option= new Option('Select', 0, true, true);
					self.$el.find('select.email_template').empty();
					self.$el.find('select.email_template').append(new_option);
					_.each(result,function(data,index){
						if(result.length == 1){
							var new_option = new Option(data.text, data.id, true, true);
						}
						else{
							var new_option = new Option(data.text, data.id, false, false);
						}
						self.$el.find('select.email_template').append(new_option)
	              	});
					self.$el.find('select.email_template').trigger('change');
				})
		},
		
		load_template_data: function(e){
			var self = this;
			var template_id = $(e.currentTarget).val();
			if(template_id != "0"){
			    var data = self.get_data();
			    rpc.query({
                    model: 'employee.mail.correspondence',
                    method: 'load_template_data',
                    args: [template_id, self.employeeId, data],
				}).then(function(result){
					CKEDITOR.instances['email_body'].setData(result['email_body']);
					self.$el.find("#email_body").val(result['email_body']);
					self.$el.find("#email_subject").val(result['email_subject']);
				})
			} else {
				CKEDITOR.instances['email_body'].setData('');
				self.$el.find("#email_body").val('');
				self.$el.find("#email_subject").val('');
			}
		},
		
		get_data : function(){
	    	var self = this;
	    	var data ={}
	    	data['email_to'] = self.$el.find('#email_to').val();
	    	//data['email_cc'] = self.$el.find('#email_cc').val();
	    	data['email_cc'] = self.emailCCTags;
	    	data['email_subject'] = self.$el.find("#email_subject").val();
	    	data['template'] = self.$el.find('select.email_template').val();
	    	data['email_body'] = self.$el.find('#email_body').val();
	    	data['employee_id'] = self.employeeId;
	    	data['education_id'] = self.educationId;
	    	data['employment_id'] = self.experienceId;
	    	data['recordType'] = self.recordType;
	    	data['reply_to'] = self.reply_to;
	    	return data;
	    },
	    
	    validate_data : function(){
	    	var self = this;
	    	var msg =""
	    	if(self.$el.find('#email_to').val().length == 0){
	    		msg += "<li>Please provide a To email address.</li>"
	    		self.$el.find('#email_to').addClass('border-danger');
	    	}
	    	else{
				self.$el.find('#email_to').removeClass('border-danger');
			}
	    	/*if(!self.$el.find('#email_to').val().trim()){
	    		msg += "<li>Please provide a To email address.</li>"
	    		self.$el.find('#email_to').addClass('border-danger');
	    	}
	    	else{
				self.$el.find('#email_to').removeClass('border-danger');
			}*/
	    	if(!self.$el.find('#email_subject').val().trim()){
	    		msg += "<li>Please provide a email subject.</li>"
	    		self.$el.find('#email_subject').addClass('border-danger');
	    	}
	    	else{
				self.$el.find('#email_subject').removeClass('border-danger');
			}
	    	if(!self.$el.find('#email_body').val().trim()){
	    		msg += "<li>Please provide a email body.</li>"
	    	}
	    	var body_html=self.$el.find('#email_body').val();
	    	var patt = /\{\{([^}]*)\}\}/gm;
			var patt_result = body_html.match(patt);
			if(patt_result){
				msg += "<li>Please fill "+patt_result+"</li>";
			}
	    	return msg;
	    },
	    
	    dragPreventDefault: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
				self.changeEmailAttachments(event, event.originalEvent.dataTransfer.files);
            }
        },
		
		changeEmailAttachments: function(event,ipfiles=[]) {
			var self = this;
			var currentEle = $(event.currentTarget).parents('.email_template_div');
			currentEle.find('.email_attachment_warning').show();
            currentEle.find(".email_attachment_warning").removeClass("text-danger");
            
            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = currentEle.find('.EmailAttachmentsClass').prop('files');
            }
            var total_length = currentEle.find('.emailAttachmentsContent').length + files.length;
            if(files.length != 0  && files.length <= parseInt(self.email_attachments_count_limit) && total_length <= parseInt(self.email_attachments_count_limit)){
				$.each(files, function (i) {
					var data = {};
            		var reg = /(.*?)\.(pdf|jpg|jpeg|png)$/i;
                    if(files[i].name.match(reg)){
						currentEle.find('.email_attachment_warning').removeClass("text-danger");
						var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.max_file_upload_size) {
								currentEle.find('.emailAttachmentsDocRows').show();
								currentEle.find('.email_attachment_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
			                    data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
			                    data['file_size'] = formatBytes(files[i].size,2);//files[i].size/1000;
			                    data['file'] =  upload.target.result.split(',')[1];
                                currentEle.find('.emailAttachmentsDocRowsUL').append(QWeb.render('emailAttachmentsDocs', {'res':data,'isDelVis':true}))
                            } 
                            else{
								currentEle.find('.email_attachment_warning').addClass("text-danger");
                            }
                       }
                   }
                   else{
						currentEle.find('.email_attachment_warning').addClass("text-danger");
					}
				});
			}
			else{
				currentEle.find('.email_attachment_warning').addClass("text-danger");
            }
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
                    //tags: true,
                    //allowClear: true,
                    multiple : true,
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
                                current_field_id : dpd.elementId,
                                dependent_value : dpd.dependent_value
                            }
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            //var index = 0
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
                }).on('select9:closing', function(e) {
                    setTimeout(function(){
	            		$('button.select9-selection__choice__remove').find('span').attr('aria-hidden',false);
	            		$('button.select9-selection__choice__remove').attr('style','font-size: 20px !important;font-weight: bold !important;color: darkred !important;');
					}, 100);
                });
            });
         },
	});

    // Add Exteneded Action to Core Registry
    core.action_registry.add('send.email.general.purpose', action_send_email);
    core.action_registry.add('send.email.template', send_email_to_candidate);
    core.action_registry.add('hr.xploria.hrms.employee.overview.dashboard', hr_xploria_hrms_employee_overview_dashboard);
    core.action_registry.add('hr.xploria.leave.management.dashboard', hr_xploria_leave_management_dashboard);
    core.action_registry.add('hr.xploria.hrms.employee.dashboard', hr_xploria_hrms_employee_dashboard);

});